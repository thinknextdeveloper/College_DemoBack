const { sql, executeQuery } = require('../database/queryExecutor');
const { withTransaction } = require('../database/transaction');
const staffRepo = require('../repositories/staff.repository');
const collegeRepo = require('../repositories/college.repository');
const auditRepo = require('../repositories/audit.repository');
const { generateNextNumber } = require('./numbering.service');
const { sendBrandedEmailAsync } = require('./email.service');
const { hashPassword, generateTempPassword } = require('../utils/password.util');
const { assertIdsInCollege } = require('../utils/tenantGuard.util');
const { ConflictError, NotFoundError, ForbiddenError } = require('../utils/appError');
const { MODULE_CODES, USER_TYPES } = require('../config/constants');

async function createStaffWithAccount(collegeId, data, actorUser) {
  if (data.departmentId) {
    await assertIdsInCollege(collegeId, 'Departments', [data.departmentId]);
  }
  if (data.designationId) {
    await assertIdsInCollege(collegeId, 'Designations', [data.designationId]);
  }
  if (data.facultyTypeId) {
    await assertIdsInCollege(collegeId, 'FacultyTypes', [data.facultyTypeId]);
  }
  if (data.facultyCategoryId) {
    await assertIdsInCollege(collegeId, 'FacultyCategories', [data.facultyCategoryId]);
  }

  const cleanEmail = data.email ? data.email.trim().toLowerCase() : null;
  const customPassword = data.password && String(data.password).trim() ? String(data.password).trim() : null;

  const result = await withTransaction(async (txReq) => {
    const staffCode = data.staffCode
      ? data.staffCode.trim().toUpperCase()
      : await generateNextNumber(collegeId, 'STAFF', {}, txReq);

    // Duplicate StaffCode guard within college
    const dupCode = await executeQuery(
      `SELECT TOP 1 StaffId FROM dbo.Staff WHERE CollegeId = @CollegeId AND StaffCode = @StaffCode AND IsDeleted = 0`,
      [
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'StaffCode', type: sql.NVarChar(40), value: staffCode },
      ],
      txReq
    );
    if (dupCode.recordset.length) {
      throw new ConflictError(`Staff code "${staffCode}" already exists in this college`);
    }

    // Duplicate Email guard within college
    if (cleanEmail) {
      const dupEmail = await executeQuery(
        `SELECT TOP 1 StaffId FROM dbo.Staff WHERE CollegeId = @CollegeId AND LOWER(Email) = @Email AND IsDeleted = 0`,
        [
          { name: 'CollegeId', type: sql.Int, value: collegeId },
          { name: 'Email', type: sql.NVarChar(150), value: cleanEmail },
        ],
        txReq
      );
      if (dupEmail.recordset.length) {
        throw new ConflictError(`A staff account with email "${cleanEmail}" already exists in this college`);
      }
    }

    const userType = data.userType || USER_TYPES.STAFF;
    let roleId = data.roleId || null;

    if (roleId) {
      const roleCheck = await executeQuery(
        `SELECT TOP 1 RoleId, CollegeId, RoleCode FROM dbo.Roles WHERE RoleId = @RoleId AND IsDeleted = 0`,
        [{ name: 'RoleId', type: sql.Int, value: roleId }],
        txReq
      );
      const roleRow = roleCheck.recordset[0];
      if (!roleRow) throw new NotFoundError('Selected role not found');
      if (roleRow.RoleCode === 'SUPER_ADMIN' || (roleRow.CollegeId !== null && roleRow.CollegeId !== collegeId)) {
        throw new ForbiddenError('Cannot assign a role outside your college');
      }
    } else {
      const roleCode = userType === USER_TYPES.HOD ? 'HOD' : 'STAFF';
      const roleRes = await executeQuery(
        `SELECT TOP 1 RoleId FROM dbo.Roles WHERE CollegeId IS NULL AND RoleCode = @RoleCode AND IsDeleted = 0`,
        [{ name: 'RoleCode', type: sql.NVarChar(60), value: roleCode }],
        txReq
      );
      roleId = roleRes.recordset[0]?.RoleId || null;
    }

    const collegeRes = await executeQuery(
      `SELECT TOP 1 CollegeCode FROM dbo.Colleges WHERE CollegeId = @CollegeId`,
      [{ name: 'CollegeId', type: sql.Int, value: collegeId }],
      txReq
    );
    const collegeCode = collegeRes.recordset[0]?.CollegeCode || `C${collegeId}`;
    const collegePrefix = collegeCode.toLowerCase().replace(/[^a-z0-9._-]/g, '');

    let username;
    if (data.username && data.username.trim()) {
      username = data.username.trim().toLowerCase();
      const dupUser = await executeQuery(
        `SELECT TOP 1 UserId FROM dbo.Users WHERE Username = @Username AND IsDeleted = 0`,
        [{ name: 'Username', type: sql.NVarChar(100), value: username }],
        txReq
      );
      if (dupUser.recordset.length) {
        throw new ConflictError(`Username "${username}" is already taken`);
      }
    } else {
      const baseUsername = `${collegePrefix}.${staffCode}`.toLowerCase().replace(/[^a-z0-9._-]/g, '_');
      const dupCheck = await executeQuery(
        `SELECT TOP 1 UserId FROM dbo.Users WHERE Username = @Username AND IsDeleted = 0`,
        [{ name: 'Username', type: sql.NVarChar(100), value: baseUsername }],
        txReq
      );
      username = dupCheck.recordset.length
        ? `${baseUsername}_${Date.now().toString().slice(-4)}`
        : baseUsername;
    }

    const rawPassword = customPassword || generateTempPassword(12);
    const passwordHash = await hashPassword(rawPassword);

    const user = await collegeRepo.createUserAccount(
      {
        collegeId,
        username,
        email: cleanEmail,
        fullName: data.fullName.trim(),
        phone: data.phone || null,
        passwordHash,
        userType,
        roleId,
        departmentId: data.departmentId || null,
        mustChangePassword: !customPassword,
        createdBy: actorUser.userId,
      },
      txReq
    );

    const staff = await staffRepo.createStaff(
      collegeId,
      user.UserId,
      staffCode,
      { ...data, email: cleanEmail },
      txReq
    );

    await auditRepo.logActivity(
      {
        collegeId,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.STAFF,
        actionType: 'CREATE_STAFF',
        entityType: 'Staff',
        entityId: staff.StaffId,
        newValues: { staffCode, username, userType },
      },
      txReq
    );

    return {
      staff,
      userId: user.UserId,
      credentials: {
        collegeCode,
        username,
        temporaryPassword: rawPassword,
        mustChangePassword: !customPassword,
      },
    };
  });

  let emailDelivery = {
    attempted: false,
    status: 'NO_EMAIL',
    message: 'No email address provided; share the temporary credentials securely with the staff member.',
  };

  if (cleanEmail) {
    try {
      const dispatch = await sendBrandedEmailAsync({
        collegeId,
        userId: result.userId,
        to: cleanEmail,
        templateCode: 'STAFF_NOTIFICATION',
        templateData: {
          staffName: result.staff.FullName,
          subject: 'Staff Portal Account Created',
          heading: 'Welcome to the Faculty / Staff Portal',
          paragraphs: ['Your staff profile and portal login account have been created.'],
          details: [
            ['College Code', result.credentials.collegeCode],
            ['Staff Code', result.staff.StaffCode],
            ['Username', result.credentials.username],
            ['Temporary Password', result.credentials.temporaryPassword],
          ],
          note: 'Please sign in at College Login and change your temporary password immediately after first login.',
        },
      });
      emailDelivery = {
        attempted: dispatch?.queued === true,
        status: dispatch?.status || 'SKIPPED',
        emailLogId: dispatch?.emailLogId || null,
        message: dispatch?.queued
          ? 'Login credentials email queued via SMTP Manager. Check Email Logs for final delivery confirmation.'
          : 'SMTP is not enabled/configured. Credentials were NOT emailed; please share them manually.',
      };
    } catch (err) {
      emailDelivery = {
        attempted: false,
        status: 'FAILED',
        message: `Email queuing failed: ${err.message}`,
      };
    }
  }

  delete result.userId;
  return { ...result, emailDelivery };
}

async function resetStaffPassword(collegeId, staffId, newPasswordInput, actorUser) {
  const staff = await staffRepo.findById(collegeId, staffId);
  if (!staff) throw new NotFoundError('Staff member not found in your college');

  const college = await collegeRepo.findCollegeById(collegeId);
  const customPassword = newPasswordInput && String(newPasswordInput).trim() ? String(newPasswordInput).trim() : null;
  const rawPassword = customPassword || generateTempPassword(12);
  const passwordHash = await hashPassword(rawPassword);

  const ok = await collegeRepo.resetUserPassword(collegeId, staff.UserId, passwordHash);
  if (!ok) throw new NotFoundError('Linked staff login user not found');

  await auditRepo.logActivity({
    collegeId,
    userId: actorUser.userId,
    moduleCode: MODULE_CODES.STAFF,
    actionType: 'RESET_STAFF_PASSWORD',
    entityType: 'Staff',
    entityId: staffId,
    newValues: { username: staff.Username },
  });

  let emailDelivery = {
    attempted: false,
    status: 'NO_EMAIL',
    message: 'No email address on file; share the new temporary password securely.',
  };

  if (staff.Email) {
    try {
      const dispatch = await sendBrandedEmailAsync({
        collegeId,
        userId: staff.UserId,
        to: staff.Email,
        templateCode: 'PASSWORD_RESET',
        templateData: {
          username: staff.Username,
          fullName: staff.FullName,
          temporaryPassword: rawPassword,
        },
      });
      emailDelivery = {
        attempted: dispatch?.queued === true,
        status: dispatch?.status || 'SKIPPED',
        emailLogId: dispatch?.emailLogId || null,
        message: dispatch?.queued
          ? 'Password reset email queued via SMTP Manager. Check Email Logs for final delivery confirmation.'
          : 'SMTP is not enabled/configured. New temporary password was NOT emailed.',
      };
    } catch (err) {
      emailDelivery = {
        attempted: false,
        status: 'FAILED',
        message: `Email queuing failed: ${err.message}`,
      };
    }
  }

  return {
    staffId: staff.StaffId,
    fullName: staff.FullName,
    credentials: {
      collegeCode: college?.CollegeCode || '',
      username: staff.Username,
      temporaryPassword: rawPassword,
      mustChangePassword: true,
    },
    emailDelivery,
  };
}

module.exports = {
  createStaffWithAccount,
  resetStaffPassword,
};
