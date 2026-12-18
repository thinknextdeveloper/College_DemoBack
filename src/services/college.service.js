const fs = require('fs');
const path = require('path');
const { sql, executeQuery } = require('../database/queryExecutor');
const { withTransaction } = require('../database/transaction');
const collegeRepo = require('../repositories/college.repository');
const rbacRepo = require('../repositories/rbac.repository');
const auditRepo = require('../repositories/audit.repository');
const { hashPassword, generateTempPassword } = require('../utils/password.util');
const { sendBrandedEmailAsync } = require('./email.service');
const { NotFoundError, ConflictError } = require('../utils/appError');
const { MODULE_CODES, USER_TYPES } = require('../config/constants');
const env = require('../config/env');

async function createCollegeWithOptionalAdmin(data, actorUser) {
  return withTransaction(async (txReq) => {
    const existing = await executeQuery(
      'SELECT TOP 1 CollegeId FROM dbo.Colleges WHERE CollegeCode = @Code AND IsDeleted = 0',
      [{ name: 'Code', type: sql.NVarChar(30), value: data.collegeCode.toUpperCase() }],
      txReq
    );
    if (existing.recordset.length) {
      throw new ConflictError(`College code ${data.collegeCode} already exists`);
    }

    const college = await collegeRepo.createCollege(data, actorUser.userId, txReq);

    let adminAccount = null;
    if (data.adminUsername && data.adminFullName) {
      const roleRes = await executeQuery(
        `SELECT TOP 1 RoleId FROM dbo.Roles WHERE CollegeId IS NULL AND RoleCode = N'COLLEGE_ADMIN' AND IsDeleted = 0`,
        [],
        txReq
      );
      const adminPassword = data.adminPassword || generateTempPassword();
      const passwordHash = await hashPassword(adminPassword);
      adminAccount = await collegeRepo.createUserAccount(
        {
          collegeId: college.CollegeId,
          username: data.adminUsername,
          email: data.adminEmail || data.email,
          fullName: data.adminFullName,
          phone: data.adminPhone || data.phone,
          passwordHash,
          userType: USER_TYPES.COLLEGE_ADMIN,
          roleId: roleRes.recordset[0]?.RoleId || null,
          mustChangePassword: !data.adminPassword,
          createdBy: actorUser.userId,
        },
        txReq
      );
      if (!data.adminPassword) {
        adminAccount.temporaryPassword = adminPassword;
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
        newValues: { collegeCode: college.CollegeCode, name: college.Name },
      },
      txReq
    );

    return { college, adminAccount };
  });
}

async function createCollegeAdmin(collegeId, data, actorUser) {
  const college = await collegeRepo.findCollegeById(collegeId);
  if (!college) throw new NotFoundError('College not found');

  const roleRes = await executeQuery(
    `SELECT TOP 1 RoleId FROM dbo.Roles WHERE CollegeId IS NULL AND RoleCode = N'COLLEGE_ADMIN' AND IsDeleted = 0`
  );
  const rawPass = data.password || generateTempPassword();
  const passwordHash = await hashPassword(rawPass);

  const user = await collegeRepo.createUserAccount({
    collegeId,
    username: data.username,
    email: data.email,
    fullName: data.fullName,
    phone: data.phone,
    passwordHash,
    userType: USER_TYPES.COLLEGE_ADMIN,
    roleId: roleRes.recordset[0]?.RoleId || null,
    mustChangePassword: !data.password,
    createdBy: actorUser.userId,
  });

  await auditRepo.logActivity({
    collegeId,
    userId: actorUser.userId,
    moduleCode: MODULE_CODES.SUPER_ADMIN,
    actionType: 'CREATE_COLLEGE_ADMIN',
    entityType: 'Users',
    entityId: user.UserId,
    newValues: { username: user.Username },
  });

  if (data.email) {
    sendBrandedEmailAsync({
      collegeId,
      userId: user.UserId,
      to: data.email,
      templateCode: 'ADMIN_NOTIFICATION',
      templateData: {
        adminName: user.FullName,
        subject: `College Admin Account Created - ${college.CollegeCode}`,
        heading: 'Your College Administrator Account Is Ready',
        paragraphs: [`You have been assigned as College Administrator for ${college.Name}.`],
        details: [
          ['College Code', college.CollegeCode],
          ['Username', user.Username],
          ['Temporary Password', data.password ? 'Configured by Super Admin' : rawPass],
        ],
      },
    }).catch(() => {});
  }

  return { ...user, temporaryPassword: data.password ? undefined : rawPass };
}

async function toggleCollegeModules(collegeId, modulesList, actorUser) {
  const college = await collegeRepo.findCollegeById(collegeId);
  if (!college) throw new NotFoundError('College not found');

  for (const m of modulesList) {
    await rbacRepo.upsertModuleSetting(
      collegeId,
      m.moduleCode,
      m.isEnabled,
      m.config ? JSON.stringify(m.config) : null,
      actorUser.userId
    );
  }

  await auditRepo.logActivity({
    collegeId,
    userId: actorUser.userId,
    moduleCode: MODULE_CODES.SUPER_ADMIN,
    actionType: 'UPDATE_COLLEGE_MODULES',
    entityType: 'ModuleSettings',
    entityId: collegeId,
    newValues: modulesList,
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
  createCollegeAdmin,
  toggleCollegeModules,
  triggerCollegeJsonBackup,
};
