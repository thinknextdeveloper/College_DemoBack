const { verifyAccessToken } = require('../utils/jwt.util');
const authRepo = require('../repositories/auth.repository');
const { resolveUserAccessContext } = require('../services/permissionResolver.service');
const { UnauthorizedError, ForbiddenError } = require('../utils/appError');
const { USER_TYPES } = require('../config/constants');
const asyncHandler = require('../utils/asyncHandler');

const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    throw new UnauthorizedError('Access token required');
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    throw new UnauthorizedError('Invalid or expired access token');
  }

  const session = await authRepo.findActiveSession(decoded.sessionId);
  if (!session) {
    throw new UnauthorizedError('Session expired or revoked');
  }

  const userContext = await authRepo.findUserContextById(decoded.sub);
  if (!userContext || !userContext.IsActive || userContext.IsLocked) {
    throw new ForbiddenError('User account is inactive or locked');
  }

  if (userContext.UserType !== USER_TYPES.SUPER_ADMIN && userContext.CollegeStatus !== 'ACTIVE') {
    throw new ForbiddenError('College is inactive');
  }

  const accessContext = await resolveUserAccessContext(userContext);

  req.user = {
    userId: userContext.UserId,
    collegeId: userContext.CollegeId || null,
    collegeCode: userContext.CollegeCode || null,
    collegeName: userContext.CollegeName || null,
    username: userContext.Username,
    fullName: userContext.FullName,
    userType: userContext.UserType,
    isSuperAdmin: userContext.UserType === USER_TYPES.SUPER_ADMIN,
    roleId: userContext.RoleId,
    roleCode: userContext.RoleCode,
    departmentId: userContext.DepartmentId || null,
    staffId: userContext.StaffId || null,
    studentId: userContext.StudentId || null,
    studentClassId: userContext.StudentClassId || null,
    studentSectionId: userContext.StudentSectionId || null,
    sessionId: decoded.sessionId,
    dataScope: accessContext.dataScope,
    enabledModuleCodes: accessContext.enabledModuleCodes,
    permissions: accessContext.permissions,
    assignedClasses: accessContext.assignedClasses,
  };

  next();
});

module.exports = { authenticate };
