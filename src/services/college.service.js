const fs = require('fs');
const path = require('path');
const { sql, executeQuery } = require('../database/queryExecutor');
const { withTransaction } = require('../database/transaction');
const collegeRepo = require('../repositories/college.repository');
const rbacRepo = require('../repositories/rbac.repository');
const auditRepo = require('../repositories/audit.repository');
const { hashPassword, generateTempPassword } = require('../utils/password.util');
const { sendBrandedEmailAsync } = require('./email.service');
const { NotFoundError, ConflictError, BadRequestError } = require('../utils/appError');
const { MODULE_CODES, USER_TYPES } = require('../config/constants');
const env = require('../config/env');

async function getGlobalCollegeAdminRoleId(txReq = null) {
  const roleRes = await executeQuery(
    `SELECT TOP 1 RoleId FROM dbo.Roles WHERE CollegeId IS NULL AND RoleCode = N'COLLEGE_ADMIN' AND IsDeleted = 0`,
    [],
    txReq
  );
  const roleId = roleRes.recordset[0]?.RoleId;
  if (!roleId) {
    throw new BadRequestError('Global COLLEGE_ADMIN role is not configured. Run database seed first.');
  }
  return roleId;
}

async function assertUsernameAvailable(username, excludeUserId = null, txReq = null) {
  const existingUser = await executeQuery(
    `SELECT TOP 1 UserId FROM dbo.Users
     WHERE Username = @Username
       AND IsDeleted = 0
       AND (@ExcludeUserId IS NULL OR UserId <> @ExcludeUserId)`,
    [
      { name: 'Username', type: sql.NVarChar(100), value: username },
      { name: 'ExcludeUserId', type: sql.Int, value: excludeUserId },
    ],
    txReq
  );
  if (existingUser.recordset.length) {
    throw new ConflictError(`Username "${username}" is already in use`);
  }
}

async function sendCollegeAdminWelcomeEmail({ college, adminAccount, rawPass, isCustomPassword, isReplacement = false }) {
  if (!adminAccount?.Email) {
    return { status: 'SKIPPED', reason: 'NO_EMAIL' };
  }
  try {
    const res = await sendBrandedEmailAsync({
      collegeId: college.CollegeId,
      userId: adminAccount.UserId,
      to: adminAccount.Email,
      templateCode: 'ADMIN_NOTIFICATION',
      templateData: {
        adminName: adminAccount.FullName,
        subject: `College Admin Account ${isReplacement ? 'Assigned' : 'Created'} - ${college.CollegeCode}`,
        heading: isReplacement
          ? 'You Have Been Assigned as College Administrator'
          : 'Your College Administrator Account Is Ready',
        paragraphs: [
          `Your administrator account for ${college.Name} (${college.CollegeCode}) has been provisioned.`,
          'Please sign in using the College Admin Login portal and change your password on first login.',
        ],
        details: [
          ['College Name', college.Name],
          ['College Code', college.CollegeCode],
          ['Username', adminAccount.Username],
          ['Temporary Password', isCustomPassword ? 'Configured by Super Admin (change required on first login)' : rawPass],
        ],
        note: 'Password change is mandatory on first login for account security.',
      },
    });
    return res || { status: 'SKIPPED', reason: 'NO_EMAIL' };
  } catch {
    return { status: 'FAILED', reason: 'EMAIL_DISPATCH_ERROR' };
  }
}

async function createCollegeWithOptionalAdmin(data, actorUser) {
  const normalizedCollegeCode = data.collegeCode.trim().toUpperCase();
  const hasAdminData = Boolean(data.adminUsername && data.adminFullName);
  const rawAdminPassword = hasAdminData ? (data.adminPassword || generateTempPassword(12)) : null;

  const txResult = await withTransaction(async (txReq) => {
    const existing = await executeQuery(
      'SELECT TOP 1 CollegeId FROM dbo.Colleges WHERE CollegeCode = @Code AND IsDeleted = 0',
      [{ name: 'Code', type: sql.NVarChar(30), value: normalizedCollegeCode }],
      txReq
    );
    if (existing.recordset.length) {
      throw new ConflictError(`College code ${normalizedCollegeCode} already exists`);
    }

    const college = await collegeRepo.createCollege(
      { ...data, collegeCode: normalizedCollegeCode },
      actorUser.userId,
      txReq
    );

    let adminAccount = null;
    if (hasAdminData) {
      await assertUsernameAvailable(data.adminUsername.trim(), null, txReq);
      const roleId = await getGlobalCollegeAdminRoleId(txReq);
      const passwordHash = await hashPassword(rawAdminPassword);
      adminAccount = await collegeRepo.createUserAccount(
        {
          collegeId: college.CollegeId,
          username: data.adminUsername.trim(),
          email: data.adminEmail || data.email || null,
          fullName: data.adminFullName.trim(),
          phone: data.adminPhone || data.phone || null,
          passwordHash,
          userType: USER_TYPES.COLLEGE_ADMIN,
          roleId,
          mustChangePassword: true,
          createdBy: actorUser.userId,
        },
        txReq
      );
      if (!data.adminPassword) {
        adminAccount.temporaryPassword = rawAdminPassword;
      }
    }

    await auditRepo.logActivity(
      {
        collegeId: college.CollegeId,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.SUPER_ADMIN,
        actionType: 'CREATE_COLLEGE',
        entityType: 'Colleges',
        entityId: college.CollegeId,
        newValues: {
          collegeCode: college.CollegeCode,
          name: college.Name,
          initialAdminUsername: adminAccount?.Username || null,
          mustChangePassword: adminAccount ? true : null,
        },
      },
      txReq
    );

    return { college, adminAccount };
  });

  let emailDelivery = null;
  if (txResult.adminAccount) {
    emailDelivery = await sendCollegeAdminWelcomeEmail({
      college: txResult.college,
      adminAccount: txResult.adminAccount,
      rawPass: rawAdminPassword,
      isCustomPassword: Boolean(data.adminPassword),
    });
  }

  return { ...txResult, emailDelivery };
}

async function listCollegeAdmins(collegeId) {
  const college = await collegeRepo.findCollegeById(collegeId);
  if (!college) throw new NotFoundError('College not found');
  return collegeRepo.listCollegeAdmins(collegeId);
}

async function createCollegeAdmin(collegeId, data, actorUser) {
  const rawPass = data.password || generateTempPassword(12);
  const replaceUserId = data.replaceUserId ? parseInt(data.replaceUserId, 10) : null;

  const { college, user, replacedAdmin } = await withTransaction(async (txReq) => {
    const col = await collegeRepo.findCollegeById(collegeId, txReq);
    if (!col) throw new NotFoundError('College not found');

    let oldAdmin = null;
    if (replaceUserId) {
      oldAdmin = await collegeRepo.findCollegeAdminById(collegeId, replaceUserId, txReq);
      if (!oldAdmin) {
        throw new NotFoundError('College Admin to replace was not found in this college');
      }
    }

    const username = data.username.trim();
    await assertUsernameAvailable(username, null, txReq);
    const roleId = await getGlobalCollegeAdminRoleId(txReq);
    const passwordHash = await hashPassword(rawPass);

    const createdUser = await collegeRepo.createUserAccount(
      {
        collegeId,
        username,
        email: data.email || null,
        fullName: data.fullName.trim(),
        phone: data.phone || null,
        passwordHash,
        userType: USER_TYPES.COLLEGE_ADMIN,
        roleId,
        mustChangePassword: true,
        createdBy: actorUser.userId,
      },
      txReq
    );

    if (oldAdmin) {
      await collegeRepo.updateCollegeAdminStatus(collegeId, oldAdmin.UserId, false, false, txReq);
      await collegeRepo.revokeUserSessions(collegeId, oldAdmin.UserId, txReq);
    }

    await auditRepo.logActivity(
      {
        collegeId,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.SUPER_ADMIN,
        actionType: oldAdmin ? 'REPLACE_COLLEGE_ADMIN' : 'CREATE_COLLEGE_ADMIN',
        entityType: 'Users',
        entityId: createdUser.UserId,
        oldValues: oldAdmin ? { replacedUserId: oldAdmin.UserId, replacedUsername: oldAdmin.Username } : null,
        newValues: { username: createdUser.Username, email: createdUser.Email, mustChangePassword: true },
      },
      txReq
    );

    return { college: col, user: createdUser, replacedAdmin: oldAdmin };
  });

  const emailDelivery = await sendCollegeAdminWelcomeEmail({
    college,
    adminAccount: user,
    rawPass,
    isCustomPassword: Boolean(data.password),
    isReplacement: Boolean(replacedAdmin),
  });

  return {
    ...user,
    mustChangePassword: true,
    replacedUserId: replacedAdmin?.UserId || null,
    temporaryPassword: data.password ? undefined : rawPass,
    emailDelivery,
  };
}

async function updateCollegeAdmin(collegeId, userId, data, actorUser) {
  return withTransaction(async (txReq) => {
    const college = await collegeRepo.findCollegeById(collegeId, txReq);
    if (!college) throw new NotFoundError('College not found');

    const existing = await collegeRepo.findCollegeAdminById(collegeId, userId, txReq);
    if (!existing) throw new NotFoundError('College Admin not found for this college');

    const nextUsername = data.username.trim();
    if (nextUsername.toLowerCase() !== existing.Username.toLowerCase()) {
      await assertUsernameAvailable(nextUsername, userId, txReq);
    }

    const updated = await collegeRepo.updateCollegeAdmin(
      collegeId,
      userId,
      {
        username: nextUsername,
        fullName: data.fullName.trim(),
        email: data.email || null,
        phone: data.phone || null,
      },
      txReq
    );

    await auditRepo.logActivity(
      {
        collegeId,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.SUPER_ADMIN,
        actionType: 'UPDATE_COLLEGE_ADMIN',
        entityType: 'Users',
        entityId: userId,
        oldValues: {
          username: existing.Username,
          fullName: existing.FullName,
          email: existing.Email,
          phone: existing.Phone,
        },
        newValues: {
          username: updated.Username,
          fullName: updated.FullName,
          email: updated.Email,
          phone: updated.Phone,
        },
      },
      txReq
    );

    return updated;
  });
}

async function updateCollegeAdminStatus(collegeId, userId, data, actorUser) {
  return withTransaction(async (txReq) => {
    const college = await collegeRepo.findCollegeById(collegeId, txReq);
    if (!college) throw new NotFoundError('College not found');

    const existing = await collegeRepo.findCollegeAdminById(collegeId, userId, txReq);
    if (!existing) throw new NotFoundError('College Admin not found for this college');

    const nextIsActive = Boolean(data.isActive);
    const nextIsLocked = data.isLocked !== undefined ? Boolean(data.isLocked) : (nextIsActive ? false : existing.IsLocked);
    const updated = await collegeRepo.updateCollegeAdminStatus(collegeId, userId, nextIsActive, nextIsLocked, txReq);

    if (!nextIsActive || nextIsLocked) {
      await collegeRepo.revokeUserSessions(collegeId, userId, txReq);
    }

    await auditRepo.logActivity(
      {
        collegeId,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.SUPER_ADMIN,
        actionType: nextIsActive ? 'ACTIVATE_COLLEGE_ADMIN' : 'DEACTIVATE_COLLEGE_ADMIN',
        entityType: 'Users',
        entityId: userId,
        oldValues: { isActive: Boolean(existing.IsActive), isLocked: Boolean(existing.IsLocked) },
        newValues: { isActive: nextIsActive, isLocked: nextIsLocked },
      },
      txReq
    );

    return updated;
  });
}

async function resetCollegeAdminPassword(collegeId, userId, newPassword, actorUser) {
  const rawPass = newPassword || generateTempPassword(12);
  const { targetAdmin } = await withTransaction(async (txReq) => {
    const college = await collegeRepo.findCollegeById(collegeId, txReq);
    if (!college) throw new NotFoundError('College not found');

    const admin = await collegeRepo.findCollegeAdminById(collegeId, userId, txReq);
    if (!admin) throw new NotFoundError('College Admin not found for this college');

    const passwordHash = await hashPassword(rawPass);
    const ok = await collegeRepo.resetUserPassword(collegeId, userId, passwordHash, txReq);
    if (!ok) throw new NotFoundError('College Admin not found for this college');

    await collegeRepo.revokeUserSessions(collegeId, userId, txReq);

    await auditRepo.logActivity(
      {
        collegeId,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.SUPER_ADMIN,
        actionType: 'RESET_COLLEGE_ADMIN_PASSWORD',
        entityType: 'Users',
        entityId: userId,
        newValues: { mustChangePassword: true },
      },
      txReq
    );

    return { college, targetAdmin: admin };
  });

  let emailDelivery = { status: 'SKIPPED', reason: 'NO_EMAIL' };
  if (targetAdmin.Email) {
    try {
      emailDelivery = await sendBrandedEmailAsync({
        collegeId,
        userId: targetAdmin.UserId,
        to: targetAdmin.Email,
        templateCode: 'PASSWORD_RESET',
        templateData: {
          username: targetAdmin.Username,
          fullName: targetAdmin.FullName,
          temporaryPassword: newPassword ? null : rawPass,
        },
      }) || emailDelivery;
    } catch {
      emailDelivery = { status: 'FAILED', reason: 'EMAIL_DISPATCH_ERROR' };
    }
  }

  return {
    userId: targetAdmin.UserId,
    username: targetAdmin.Username,
    email: targetAdmin.Email,
    mustChangePassword: true,
    temporaryPassword: newPassword ? undefined : rawPass,
    emailDelivery,
  };
}

async function toggleCollegeModules(collegeId, modulesList, actorUser) {
  const college = await collegeRepo.findCollegeById(collegeId);
  if (!college) throw new NotFoundError('College not found');

  const hasSuperAdmin = modulesList.some(
    (m) => String(m.moduleCode || '').toUpperCase() === MODULE_CODES.SUPER_ADMIN
  );
  if (hasSuperAdmin) {
    throw new BadRequestError('Super Admin Control is a global platform privilege and cannot be configured per college');
  }

  await withTransaction(async (txReq) => {
    for (const m of modulesList) {
      await executeQuery(
        `MERGE dbo.ModuleSettings AS target
         USING (SELECT @CollegeId AS CollegeId, @ModuleCode AS ModuleCode) AS src
         ON target.CollegeId = src.CollegeId AND target.ModuleCode = src.ModuleCode
         WHEN MATCHED THEN
           UPDATE SET IsEnabled = @IsEnabled, ConfigJson = @ConfigJson, UpdatedBy = @UpdatedBy, UpdatedAt = SYSUTCDATETIME()
         WHEN NOT MATCHED THEN
           INSERT (CollegeId, ModuleCode, IsEnabled, ConfigJson, UpdatedBy)
           VALUES (@CollegeId, @ModuleCode, @IsEnabled, @ConfigJson, @UpdatedBy);`,
        [
          { name: 'CollegeId', type: sql.Int, value: collegeId },
          { name: 'ModuleCode', type: sql.NVarChar(50), value: m.moduleCode },
          { name: 'IsEnabled', type: sql.Bit, value: m.isEnabled ? 1 : 0 },
          { name: 'ConfigJson', type: sql.NVarChar(sql.MAX), value: m.config ? JSON.stringify(m.config) : null },
          { name: 'UpdatedBy', type: sql.Int, value: actorUser.userId },
        ],
        txReq
      );
    }

    await auditRepo.logActivity(
      {
        collegeId,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.SUPER_ADMIN,
        actionType: 'UPDATE_COLLEGE_MODULES',
        entityType: 'ModuleSettings',
        entityId: collegeId,
        newValues: modulesList,
      },
      txReq
    );
  });

  return rbacRepo.getEnabledModulesForCollege(collegeId);
}

async function triggerCollegeJsonBackup(collegeId, actorUser) {
  const backupDir = path.resolve(__dirname, '../../', env.BACKUP_DIR);
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = collegeId ? `college_${collegeId}_${stamp}.json` : `platform_snapshot_${stamp}.json`;
  const filePath = path.join(backupDir, fileName);

  const tables = ['Colleges', 'Users', 'Departments', 'Courses', 'Staff', 'Students', 'Enquiries', 'Registrations', 'Admissions'];
  const snapshot = { exportedAt: new Date().toISOString(), collegeId, data: {} };

  for (const tbl of tables) {
    const query = collegeId && tbl !== 'Colleges'
      ? `SELECT * FROM dbo.${tbl} WHERE CollegeId = @CollegeId`
      : collegeId && tbl === 'Colleges'
        ? `SELECT * FROM dbo.Colleges WHERE CollegeId = @CollegeId`
        : `SELECT * FROM dbo.${tbl}`;
    const res = await executeQuery(
      query,
      collegeId ? [{ name: 'CollegeId', type: sql.Int, value: collegeId }] : []
    );
    snapshot.data[tbl] = res.recordset.map((row) => {
      if ('PasswordHash' in row) {
        const clone = { ...row };
        delete clone.PasswordHash;
        return clone;
      }
      return row;
    });
  }

  const jsonContent = JSON.stringify(snapshot, null, 2);
  fs.writeFileSync(filePath, jsonContent, 'utf8');
  const stats = fs.statSync(filePath);

  return collegeRepo.insertBackupHistory({
    collegeId,
    backupType: collegeId ? 'COLLEGE_EXPORT' : 'FULL_SNAPSHOT',
    fileName,
    filePath,
    sizeBytes: stats.size,
    status: 'SUCCESS',
    triggeredByUserId: actorUser.userId,
    notes: 'Automated JSON tenant backup snapshot',
  });
}

module.exports = {
  createCollegeWithOptionalAdmin,
  listCollegeAdmins,
  createCollegeAdmin,
  updateCollegeAdmin,
  updateCollegeAdminStatus,
  resetCollegeAdminPassword,
  toggleCollegeModules,
  triggerCollegeJsonBackup,
};
