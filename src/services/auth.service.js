const crypto = require('crypto');
const authRepo = require('../repositories/auth.repository');
const auditRepo = require('../repositories/audit.repository');
const { resolveUserAccessContext } = require('./permissionResolver.service');
const menuService = require('./menu.service');
const { verifyPassword, hashPassword, hashToken } = require('../utils/password.util');
const { signAccessToken, signRefreshToken, verifyRefreshToken } = require('../utils/jwt.util');
const { UnauthorizedError, ForbiddenError, BadRequestError } = require('../utils/appError');
const { USER_TYPES, MODULE_CODES } = require('../config/constants');

function getRefreshExpiryDate() {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  return d;
}

function formatUserPayload(userContext, accessContext, menuContext = null) {
  return {
    userId: userContext.UserId,
    collegeId: userContext.CollegeId,
    collegeCode: userContext.CollegeCode || null,
    collegeName: userContext.CollegeName || null,
    collegeShortName: userContext.CollegeShortName || null,
    collegeLogoFileId: userContext.CollegeLogoFileId || null,
    themeColor: userContext.ThemeColor || null,
    username: userContext.Username,
    email: userContext.Email,
    fullName: userContext.FullName,
    phone: userContext.Phone,
    userType: userContext.UserType,
    roleId: userContext.RoleId,
    roleCode: userContext.RoleCode,
    roleName: userContext.RoleName,
    departmentId: userContext.DepartmentId,
    staffId: userContext.StaffId || null,
    staffCode: userContext.StaffCode || null,
    studentId: userContext.StudentId || null,
    admissionNo: userContext.AdmissionNo || null,
    rollNo: userContext.RollNo || null,
    studentClassId: userContext.StudentClassId || null,
    studentSemesterId: userContext.StudentSemesterId || null,
    studentSectionId: userContext.StudentSectionId || null,
    mustChangePassword: Boolean(userContext.MustChangePassword),
    passwordExpiresAt: userContext.PasswordExpiresAt || null,
    dataScope: accessContext.dataScope,
    enabledModules: accessContext.enabledModuleCodes,
    modules: accessContext.modules,
    permissions: accessContext.permissions,
    assignedClasses: accessContext.assignedClasses,
    panelKey: menuContext?.panelKey || null,
    menus: menuContext?.menus || [],
    homeRoute: menuContext?.homeRoute || null,
  };
}

function parseAllowedUserTypes(jsonStr) {
  try {
    const arr = JSON.parse(jsonStr);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

async function getPublicConfig() {
  return authRepo.getPublicSystemConfig();
}

/**
 * Database-driven login portals from dbo.LoginPortals.
 * Only active portals that have at least one active user in dbo.Users are returned.
 */
async function getLoginTypes() {
  const [portals, activeTypes] = await Promise.all([
    authRepo.listLoginPortals(),
    authRepo.findActiveUserTypes(),
  ]);
  const existingUserTypes = new Set(activeTypes);

  return portals
    .map((p) => {
      const userTypes = parseAllowedUserTypes(p.AllowedUserTypesJson);
      return {
        portalId: p.PortalId,
        key: p.PortalKey,
        title: p.Title,
        description: p.Description,
        icon: p.Icon || 'Building2',
        usernameLabel: p.UsernameLabel || 'Username',
        usernamePlaceholder: p.UsernamePlaceholder || 'Enter username',
        requiresCollegeCode: Boolean(p.RequiresCollegeCode),
        displayOrder: p.DisplayOrder,
        userTypes,
      };
    })
    .filter((p) => p.userTypes.some((t) => existingUserTypes.has(t)))
    .map(({ userTypes, ...rest }) => rest);
}

async function login({ collegeCode, username, password, loginType, ipAddress, userAgent }) {
  let portal = null;
  if (loginType) {
    const dbPortals = await authRepo.listLoginPortals();
    const matched = dbPortals.find((p) => p.PortalKey === loginType);
    if (!matched) {
      throw new BadRequestError('Invalid login type');
    }
    portal = {
      key: matched.PortalKey,
      requiresCollegeCode: Boolean(matched.RequiresCollegeCode),
      userTypes: parseAllowedUserTypes(matched.AllowedUserTypesJson),
    };
    if (portal.requiresCollegeCode && !collegeCode?.trim()) {
      throw new BadRequestError('College code is required');
    }
  }

  // Login types that do not use a college code ignore any code sent by the client
  const normalizedCode = portal
    ? (portal.requiresCollegeCode ? collegeCode.trim().toUpperCase() : null)
    : (collegeCode?.trim() ? collegeCode.trim().toUpperCase() : null);
  const normalizedUsername = username.trim();

  const user = await authRepo.findUserForLogin(normalizedUsername, normalizedCode);

  if (!user) {
    await authRepo.insertLoginHistory({
      collegeCodeAttempted: normalizedCode,
      usernameAttempted: normalizedUsername,
      status: 'FAILED',
      failureReason: 'Invalid credentials or college code',
      ipAddress,
      userAgent,
    });
    throw new UnauthorizedError('Invalid college code, username, or password');
  }

  // Enforce CollegeId isolation on login: if a collegeCode was provided, Super Admin cannot log into it,
  // and if user belongs to a college, that college must be ACTIVE.
  if (user.UserType === USER_TYPES.SUPER_ADMIN && normalizedCode) {
    await authRepo.insertLoginHistory({
      userId: user.UserId,
      collegeCodeAttempted: normalizedCode,
      usernameAttempted: normalizedUsername,
      status: 'BLOCKED',
      failureReason: 'Super Admin cannot login with college code',
      ipAddress,
      userAgent,
    });
    throw new UnauthorizedError('Invalid credentials for specified college');
  }

  if (user.UserType !== USER_TYPES.SUPER_ADMIN) {
    if (!user.CollegeId || user.CollegeStatus !== 'ACTIVE') {
      await authRepo.insertLoginHistory({
        userId: user.UserId,
        collegeId: user.CollegeId,
        collegeCodeAttempted: normalizedCode,
        usernameAttempted: normalizedUsername,
        status: 'BLOCKED',
        failureReason: 'College account is inactive',
        ipAddress,
        userAgent,
      });
      throw new ForbiddenError('College account is currently inactive. Contact Super Admin.');
    }
  }

  if (!user.IsActive || user.IsLocked) {
    await authRepo.insertLoginHistory({
      userId: user.UserId,
      collegeId: user.CollegeId,
      collegeCodeAttempted: normalizedCode,
      usernameAttempted: normalizedUsername,
      status: 'BLOCKED',
      failureReason: user.IsLocked ? 'Account locked' : 'Account inactive',
      ipAddress,
      userAgent,
    });
    throw new ForbiddenError('User account is inactive or locked.');
  }

  if (user.PasswordExpiresAt && new Date(user.PasswordExpiresAt) < new Date()) {
    await authRepo.insertLoginHistory({
      userId: user.UserId,
      collegeId: user.CollegeId,
      collegeCodeAttempted: normalizedCode,
      usernameAttempted: normalizedUsername,
      status: 'BLOCKED',
      failureReason: 'Password expired',
      ipAddress,
      userAgent,
    });
    throw new ForbiddenError('Your password has expired. Contact your administrator to reset it.');
  }

  const passwordMatches = await verifyPassword(password, user.PasswordHash);
  if (!passwordMatches) {
    await authRepo.insertLoginHistory({
      userId: user.UserId,
      collegeId: user.CollegeId,
      collegeCodeAttempted: normalizedCode,
      usernameAttempted: normalizedUsername,
      status: 'FAILED',
      failureReason: 'Incorrect password',
      ipAddress,
      userAgent,
    });
    throw new UnauthorizedError('Invalid college code, username, or password');
  }

  // The user must belong to the login type they used (e.g. a student cannot use the Admin card).
  // Same generic message as a wrong password so account types are not revealed.
  if (portal && !portal.userTypes.includes(user.UserType)) {
    await authRepo.insertLoginHistory({
      userId: user.UserId,
      collegeId: user.CollegeId,
      collegeCodeAttempted: normalizedCode,
      usernameAttempted: normalizedUsername,
      status: 'BLOCKED',
      failureReason: `User type ${user.UserType} cannot use ${portal.key} login`,
      ipAddress,
      userAgent,
    });
    throw new UnauthorizedError('Invalid college code, username, or password');
  }

  const sessionId = crypto.randomUUID();
  const tokenPayload = {
    sub: user.UserId,
    collegeId: user.CollegeId || null,
    userType: user.UserType,
    roleId: user.RoleId,
    sessionId,
  };

  const accessToken = signAccessToken(tokenPayload);
  const refreshToken = signRefreshToken(tokenPayload);
  const refreshTokenHash = hashToken(refreshToken);
  const expiresAt = getRefreshExpiryDate();

  await authRepo.insertSession({
    sessionId,
    userId: user.UserId,
    collegeId: user.CollegeId || null,
    refreshTokenHash,
    ipAddress,
    userAgent,
    expiresAt,
  });

  await authRepo.updateLastLogin(user.UserId);
  await authRepo.insertLoginHistory({
    userId: user.UserId,
    collegeId: user.CollegeId || null,
    collegeCodeAttempted: normalizedCode,
    usernameAttempted: normalizedUsername,
    status: 'SUCCESS',
    ipAddress,
    userAgent,
  });

  const userContext = await authRepo.findUserContextById(user.UserId);
  const accessContext = await resolveUserAccessContext(userContext);
  const menuContext = await menuService.resolveMenusForUser(userContext, accessContext);

  return {
    accessToken,
    refreshToken,
    user: formatUserPayload(userContext, accessContext, menuContext),
  };
}

async function refreshSession(refreshToken) {
  if (!refreshToken) {
    throw new UnauthorizedError('Refresh token is missing');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch {
    throw new UnauthorizedError('Invalid or expired refresh token');
  }

  const session = await authRepo.findActiveSession(decoded.sessionId);
  if (!session || session.RefreshTokenHash !== hashToken(refreshToken)) {
    throw new UnauthorizedError('Session revoked or expired');
  }

  const userContext = await authRepo.findUserContextById(decoded.sub);
  if (!userContext || !userContext.IsActive || userContext.IsLocked) {
    throw new ForbiddenError('User account is inactive');
  }
  if (userContext.UserType !== USER_TYPES.SUPER_ADMIN && userContext.CollegeStatus !== 'ACTIVE') {
    throw new ForbiddenError('College account is inactive');
  }

  const newPayload = {
    sub: userContext.UserId,
    collegeId: userContext.CollegeId || null,
    userType: userContext.UserType,
    roleId: userContext.RoleId,
    sessionId: session.SessionId,
  };

  const newAccessToken = signAccessToken(newPayload);
  const newRefreshToken = signRefreshToken(newPayload);
  await authRepo.rotateSessionToken(session.SessionId, hashToken(newRefreshToken), getRefreshExpiryDate());

  const accessContext = await resolveUserAccessContext(userContext);
  const menuContext = await menuService.resolveMenusForUser(userContext, accessContext);

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    user: formatUserPayload(userContext, accessContext, menuContext),
  };
}

async function logout(sessionId) {
  if (sessionId) {
    await authRepo.revokeSession(sessionId);
  }
}

async function getProfile(userId) {
  const userContext = await authRepo.findUserContextById(userId);
  if (!userContext) {
    throw new UnauthorizedError('User not found');
  }
  const accessContext = await resolveUserAccessContext(userContext);
  const menuContext = await menuService.resolveMenusForUser(userContext, accessContext);
  return formatUserPayload(userContext, accessContext, menuContext);
}

async function changePassword({ userId, collegeId, currentPassword, newPassword, ipAddress, userAgent }) {
  const userContext = await authRepo.findUserContextById(userId);
  if (!userContext) throw new UnauthorizedError('User not found');

  const fullUser = await authRepo.findUserForLogin(userContext.Username, userContext.CollegeCode || null);
  const matches = await verifyPassword(currentPassword, fullUser.PasswordHash);
  if (!matches) {
    throw new BadRequestError('Current password is incorrect');
  }

  const newHash = await hashPassword(newPassword);
  await authRepo.updatePassword(userId, newHash);
  await auditRepo.logActivity({
    collegeId,
    userId,
    moduleCode: MODULE_CODES.SETTINGS,
    actionType: 'CHANGE_PASSWORD',
    entityType: 'Users',
    entityId: userId,
    ipAddress,
    userAgent,
  });
}

module.exports = {
  getPublicConfig,
  getLoginTypes,
  login,
  refreshSession,
  logout,
  getProfile,
  changePassword,
};