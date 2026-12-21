const { sql, executeQuery } = require('../database/queryExecutor');
const { withTransaction } = require('../database/transaction');
const collegeRepo = require('../repositories/college.repository');
const rbacRepo = require('../repositories/rbac.repository');
const auditRepo = require('../repositories/audit.repository');
const { generateNextNumber } = require('./numbering.service');
const { sendBrandedEmailAsync } = require('./email.service');
const { hashPassword, generateTempPassword } = require('../utils/password.util');
const { assertIdsInCollege } = require('../utils/tenantGuard.util');
const { BadRequestError, ConflictError, ForbiddenError, NotFoundError } = require('../utils/appError');
const { MODULE_CODES, USER_TYPES } = require('../config/constants');

function parsePositiveInt(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

async function resolveRoleForCollegeUser(collegeId, userType, roleId, txReq = null) {
  if (userType === USER_TYPES.SUPER_ADMIN) {
    throw new BadRequestError('Creating college-scoped SUPER_ADMIN accounts is not allowed');
  }

  if (roleId) {
    const res = await executeQuery(
      `SELECT TOP 1 RoleId, CollegeId, RoleCode, RoleName FROM dbo.Roles WHERE RoleId = @RoleId AND IsDeleted = 0`,
      [{ name: 'RoleId', type: sql.Int, value: roleId }],
      txReq
    );
    const role = res.recordset[0];
    if (!role) throw new NotFoundError('Selected role not found');
    if (role.RoleCode === 'SUPER_ADMIN') {
      throw new ForbiddenError('Cannot assign SUPER_ADMIN role to a college user');
    }
    if (role.CollegeId !== null && role.CollegeId !== collegeId) {
      throw new ForbiddenError('Selected role belongs to a different college');
    }
    return role;
  }

  const defaultRoleCode = userType === USER_TYPES.CUSTOM ? 'STAFF' : userType;
  const res = await executeQuery(
    `SELECT TOP 1 RoleId, CollegeId, RoleCode, RoleName
     FROM dbo.Roles
     WHERE CollegeId IS NULL AND RoleCode = @RoleCode AND IsDeleted = 0`,
    [{ name: 'RoleCode', type: sql.NVarChar(60), value: defaultRoleCode }],
    txReq
  );
  const role = res.recordset[0];
  if (!role) {
    throw new BadRequestError(`Default role "${defaultRoleCode}" not found`);
  }
  return role;
}

async function assertUsernameAvailable(username, excludeUserId = null, txReq = null) {
  const res = await executeQuery(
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
  if (res.recordset.length) {
    throw new ConflictError(`Username "${username}" is already in use`);
  }
}

async function sendUserCredentialsEmail({ college, user, rawPassword, isReset = false, isCustomPassword = false }) {
  if (!user?.Email) return { status: 'SKIPPED', reason: 'NO_EMAIL' };

  const templateCode = isReset
    ? 'PASSWORD_RESET'
    : user.UserType === USER_TYPES.STUDENT
      ? 'STUDENT_ACCOUNT_CREDENTIALS'
      : user.UserType === USER_TYPES.COLLEGE_ADMIN
        ? 'ADMIN_NOTIFICATION'
        : 'STAFF_NOTIFICATION';

  const templateData = isReset
    ? {
        username: user.Username,
        fullName: user.FullName,
        temporaryPassword: isCustomPassword ? null : rawPassword,
      }
    : user.UserType === USER_TYPES.STUDENT
      ? {
          studentName: user.FullName,
          collegeCode: college?.CollegeCode || '-',
          username: user.Username,
          temporaryPassword: isCustomPassword ? 'Configured by administrator' : rawPassword,
          admissionNo: user.AdmissionNo || '-',
        }
      : {
          adminName: user.FullName,
          staffName: user.FullName,
          subject: `ERP Login Credentials - ${college?.CollegeCode || 'ERP'}`,
          heading: 'Your ERP Portal Account Is Ready',
          paragraphs: [
            `Your ${user.UserType} account for ${college?.Name || 'Multi-College ERP'} has been created.`,
            'Please sign in and change your temporary password on first login.',
          ],
          details: [
            ['College Code', college?.CollegeCode || '-'],
            ['Username', user.Username],
            ['Role Type', user.UserType],
            ['Temporary Password', isCustomPassword ? 'Configured by administrator' : rawPassword],
          ],
          note: 'Password change is mandatory on first login for security.',
        };

  try {
    return (await sendBrandedEmailAsync({
      collegeId: user.CollegeId || null,
      userId: user.UserId,
      to: user.Email,
      templateCode,
      templateData,
    })) || { status: 'SKIPPED', reason: 'NO_EMAIL' };
  } catch {
    return { status: 'FAILED', reason: 'EMAIL_DISPATCH_ERROR' };
  }
}

async function getFilterOptions(collegeId = null) {
  const colId = parsePositiveInt(collegeId);
  const [collegesRes, rolesRes, deptRes, courseRes, sessionRes, batchRes, admissionBatchRes] = await Promise.all([
    executeQuery(`SELECT CollegeId, CollegeCode, Name, Status FROM dbo.Colleges WHERE IsDeleted = 0 ORDER BY Name ASC`),
    executeQuery(
      `SELECT RoleId, CollegeId, RoleCode, RoleName, DataScope, IsSystemRole
       FROM dbo.Roles
       WHERE IsDeleted = 0 AND (@CollegeId IS NULL OR CollegeId IS NULL OR CollegeId = @CollegeId)
       ORDER BY IsSystemRole DESC, RoleName ASC`,
      [{ name: 'CollegeId', type: sql.Int, value: colId }]
    ),
    executeQuery(
      `SELECT DepartmentId, CollegeId, DepartmentCode, DepartmentName
       FROM dbo.Departments
       WHERE IsDeleted = 0 AND (@CollegeId IS NULL OR CollegeId = @CollegeId)
       ORDER BY DepartmentName ASC`,
      [{ name: 'CollegeId', type: sql.Int, value: colId }]
    ),
    executeQuery(
      `SELECT CourseId, CollegeId, DepartmentId, CourseCode, CourseName
       FROM dbo.Courses
       WHERE IsDeleted = 0 AND (@CollegeId IS NULL OR CollegeId = @CollegeId)
       ORDER BY CourseName ASC`,
      [{ name: 'CollegeId', type: sql.Int, value: colId }]
    ),
    executeQuery(
      `SELECT SessionId, CollegeId, SessionName, IsCurrent
       FROM dbo.AcademicSessions
       WHERE IsDeleted = 0 AND (@CollegeId IS NULL OR CollegeId = @CollegeId)
       ORDER BY IsCurrent DESC, StartDate DESC`,
      [{ name: 'CollegeId', type: sql.Int, value: colId }]
    ),
    executeQuery(
      `SELECT BatchId, CollegeId, BatchName, BatchCode, CourseId, DepartmentId, SessionId
       FROM dbo.Batches
       WHERE IsDeleted = 0 AND (@CollegeId IS NULL OR CollegeId = @CollegeId)
       ORDER BY BatchName ASC`,
      [{ name: 'CollegeId', type: sql.Int, value: colId }]
    ),
    executeQuery(
      `SELECT DISTINCT AdmissionBatch
       FROM dbo.Students
       WHERE IsDeleted = 0
         AND AdmissionBatch IS NOT NULL AND LTRIM(RTRIM(AdmissionBatch)) <> N''
         AND (@CollegeId IS NULL OR CollegeId = @CollegeId)
       ORDER BY AdmissionBatch ASC`,
      [{ name: 'CollegeId', type: sql.Int, value: colId }]
    ),
  ]);

  let unlinkedStaff = [];
  let unlinkedStudents = [];
  if (colId) {
    const [stRes, stuRes] = await Promise.all([
      executeQuery(
        `SELECT TOP 200 StaffId, StaffCode, FullName, Email, Phone, DepartmentId, Designation
         FROM dbo.Staff
         WHERE CollegeId = @CollegeId AND UserId IS NULL AND IsDeleted = 0
         ORDER BY FullName ASC`,
        [{ name: 'CollegeId', type: sql.Int, value: colId }]
      ),
      executeQuery(
        `SELECT TOP 200 StudentId, AdmissionNo, RollNo, StudentName, Email, MobileNumber, DepartmentId, CourseId, SessionId, BatchId, AdmissionBatch
         FROM dbo.Students
         WHERE CollegeId = @CollegeId AND UserId IS NULL AND IsDeleted = 0
         ORDER BY StudentName ASC`,
        [{ name: 'CollegeId', type: sql.Int, value: colId }]
      ),
    ]);
    unlinkedStaff = stRes.recordset;
    unlinkedStudents = stuRes.recordset;
  }

  return {
    colleges: collegesRes.recordset,
    roles: rolesRes.recordset,
    departments: deptRes.recordset,
    courses: courseRes.recordset,
    sessions: sessionRes.recordset,
    batches: batchRes.recordset,
    admissionBatches: admissionBatchRes.recordset.map((r) => r.AdmissionBatch),
    unlinkedStaff,
    unlinkedStudents,
  };
}

async function listUsers(query, { offset = 0, limit = 25 } = {}) {
  return collegeRepo.listGlobalUsers({
    collegeId: parsePositiveInt(query.collegeId),
    userType: query.userType ? String(query.userType).trim().toUpperCase() || null : null,
    roleId: parsePositiveInt(query.roleId),
    departmentId: parsePositiveInt(query.departmentId),
    courseId: parsePositiveInt(query.courseId),
    sessionId: parsePositiveInt(query.sessionId),
    batchId: parsePositiveInt(query.batchId),
    admissionBatch: query.admissionBatch ? String(query.admissionBatch).trim() || null : null,
    status: query.status ? String(query.status).trim().toUpperCase() || null : null,
    search: query.search ? String(query.search).trim() || null : null,
    offset,
    limit,
  });
}

async function getUserDetail(userId) {
  const user = await collegeRepo.findGlobalUserDetail(userId);
  if (!user) throw new NotFoundError('User not found');
  const [sessions, loginHistoryRes, overrides] = await Promise.all([
    collegeRepo.listUserActiveSessions(userId),
    auditRepo.listLoginHistory({ userId, username: user.Username, offset: 0, limit: 25 }),
    rbacRepo.getUserPermissionOverrides(userId),
  ]);
  return {
    user,
    activeSessions: sessions,
    loginHistory: loginHistoryRes.rows,
    permissionOverrides: overrides,
  };
}

async function createUser(data, actorUser) {
  const collegeId = parsePositiveInt(data.collegeId);
  if (!collegeId) {
    throw new BadRequestError('College is required for creating a user account');
  }

  const userType = String(data.userType || '').toUpperCase();
  const rawPassword = data.password || generateTempPassword(12);

  const txResult = await withTransaction(async (txReq) => {
    const college = await collegeRepo.findCollegeById(collegeId, txReq);
    if (!college) throw new NotFoundError('College not found');

    const role = await resolveRoleForCollegeUser(collegeId, userType, parsePositiveInt(data.roleId), txReq);

    const deptId = parsePositiveInt(data.departmentId);
    if (deptId) {
      await assertIdsInCollege(collegeId, 'Departments', [deptId], txReq);
    }

    const username = data.username.trim();
    await assertUsernameAvailable(username, null, txReq);

    const passwordHash = await hashPassword(rawPassword);

    // Handle linked STUDENT profile strictly
    let linkedStudent = null;
    if (userType === USER_TYPES.STUDENT) {
      const studentId = parsePositiveInt(data.studentId);
      if (!studentId) {
        throw new BadRequestError('Select an existing unlinked student record (or use Student Bulk Login) so the account stays linked to a student profile.');
      }
      const stuRes = await executeQuery(
        `SELECT TOP 1 StudentId, CollegeId, UserId, AdmissionNo, StudentName, Email, MobileNumber, DepartmentId
         FROM dbo.Students
         WHERE StudentId = @StudentId AND CollegeId = @CollegeId AND IsDeleted = 0`,
        [
          { name: 'StudentId', type: sql.Int, value: studentId },
          { name: 'CollegeId', type: sql.Int, value: collegeId },
        ],
        txReq
      );
      linkedStudent = stuRes.recordset[0];
      if (!linkedStudent) throw new NotFoundError('Student record not found in the selected college');
      if (linkedStudent.UserId) throw new ConflictError('Selected student already has a linked login account');
    }

    // Handle linked or newly created STAFF / HOD profile
    let linkedStaff = null;
    if (userType === USER_TYPES.STAFF || userType === USER_TYPES.HOD) {
      const staffId = parsePositiveInt(data.staffId);
      if (staffId) {
        const stRes = await executeQuery(
          `SELECT TOP 1 StaffId, CollegeId, UserId, StaffCode, FullName, Email, Phone, DepartmentId
           FROM dbo.Staff
           WHERE StaffId = @StaffId AND CollegeId = @CollegeId AND IsDeleted = 0`,
          [
            { name: 'StaffId', type: sql.Int, value: staffId },
            { name: 'CollegeId', type: sql.Int, value: collegeId },
          ],
          txReq
        );
        linkedStaff = stRes.recordset[0];
        if (!linkedStaff) throw new NotFoundError('Staff record not found in the selected college');
        if (linkedStaff.UserId) throw new ConflictError('Selected staff profile already has a linked login account');
      }
    }

    const effectiveDeptId = deptId || linkedStaff?.DepartmentId || linkedStudent?.DepartmentId || null;

    const createdUser = await collegeRepo.createUserAccount(
      {
        collegeId,
        username,
        email: data.email || linkedStaff?.Email || linkedStudent?.Email || null,
        fullName: data.fullName.trim(),
        phone: data.phone || linkedStaff?.Phone || linkedStudent?.MobileNumber || null,
        passwordHash,
        userType,
        roleId: role.RoleId,
        departmentId: effectiveDeptId,
        mustChangePassword: true,
        createdBy: actorUser.userId,
      },
      txReq
    );

    if (userType === USER_TYPES.STUDENT && linkedStudent) {
      await executeQuery(
        `UPDATE dbo.Students SET UserId = @UserId, UpdatedAt = SYSUTCDATETIME()
         WHERE StudentId = @StudentId AND CollegeId = @CollegeId AND UserId IS NULL`,
        [
          { name: 'UserId', type: sql.Int, value: createdUser.UserId },
          { name: 'StudentId', type: sql.Int, value: linkedStudent.StudentId },
          { name: 'CollegeId', type: sql.Int, value: collegeId },
        ],
        txReq
      );
      createdUser.StudentId = linkedStudent.StudentId;
      createdUser.AdmissionNo = linkedStudent.AdmissionNo;
    }

    if (userType === USER_TYPES.STAFF || userType === USER_TYPES.HOD) {
      if (linkedStaff) {
        await executeQuery(
          `UPDATE dbo.Staff
           SET UserId = @UserId,
               DepartmentId = COALESCE(@DepartmentId, DepartmentId),
               UpdatedAt = SYSUTCDATETIME()
           WHERE StaffId = @StaffId AND CollegeId = @CollegeId AND UserId IS NULL`,
          [
            { name: 'UserId', type: sql.Int, value: createdUser.UserId },
            { name: 'DepartmentId', type: sql.Int, value: effectiveDeptId },
            { name: 'StaffId', type: sql.Int, value: linkedStaff.StaffId },
            { name: 'CollegeId', type: sql.Int, value: collegeId },
          ],
          txReq
        );
        createdUser.StaffId = linkedStaff.StaffId;
        createdUser.StaffCode = linkedStaff.StaffCode;
      } else {
        const staffCode = data.staffCode?.trim()
          ? data.staffCode.trim().toUpperCase()
          : await generateNextNumber(collegeId, 'STAFF', {}, txReq);
        const dupStaff = await executeQuery(
          `SELECT TOP 1 StaffId FROM dbo.Staff WHERE CollegeId = @CollegeId AND StaffCode = @StaffCode AND IsDeleted = 0`,
          [
            { name: 'CollegeId', type: sql.Int, value: collegeId },
            { name: 'StaffCode', type: sql.NVarChar(40), value: staffCode },
          ],
          txReq
        );
        if (dupStaff.recordset.length) {
          throw new ConflictError(`Staff code "${staffCode}" already exists in this college`);
        }
        const stInsert = await executeQuery(
          `INSERT INTO dbo.Staff (CollegeId, UserId, StaffCode, DepartmentId, FullName, Designation, Phone, Email, Status)
           OUTPUT INSERTED.StaffId, INSERTED.StaffCode
           VALUES (@CollegeId, @UserId, @StaffCode, @DepartmentId, @FullName, @Designation, @Phone, @Email, N'ACTIVE')`,
          [
            { name: 'CollegeId', type: sql.Int, value: collegeId },
            { name: 'UserId', type: sql.Int, value: createdUser.UserId },
            { name: 'StaffCode', type: sql.NVarChar(40), value: staffCode },
            { name: 'DepartmentId', type: sql.Int, value: effectiveDeptId },
            { name: 'FullName', type: sql.NVarChar(150), value: createdUser.FullName },
            { name: 'Designation', type: sql.NVarChar(100), value: data.designation || (userType === USER_TYPES.HOD ? 'Head of Department' : 'Faculty') },
            { name: 'Phone', type: sql.NVarChar(30), value: createdUser.Phone || null },
            { name: 'Email', type: sql.NVarChar(150), value: createdUser.Email || null },
          ],
          txReq
        );
        createdUser.StaffId = stInsert.recordset[0]?.StaffId || null;
        createdUser.StaffCode = stInsert.recordset[0]?.StaffCode || staffCode;
      }
    }

    await auditRepo.logActivity(
      {
        collegeId,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.SUPER_ADMIN,
        actionType: 'CREATE_GLOBAL_USER',
        entityType: 'Users',
        entityId: createdUser.UserId,
        newValues: {
          username: createdUser.Username,
          userType,
          roleId: role.RoleId,
          departmentId: effectiveDeptId,
          staffId: createdUser.StaffId || null,
          studentId: createdUser.StudentId || null,
          mustChangePassword: true,
        },
      },
      txReq
    );

    return { college, user: createdUser };
  });

  const emailDelivery = await sendUserCredentialsEmail({
    college: txResult.college,
    user: txResult.user,
    rawPassword,
    isReset: false,
    isCustomPassword: Boolean(data.password),
  });

  return {
    ...txResult.user,
    mustChangePassword: true,
    temporaryPassword: data.password ? undefined : rawPassword,
    emailDelivery,
  };
}

async function updateUser(userId, data, actorUser) {
  return withTransaction(async (txReq) => {
    const existing = await collegeRepo.findGlobalUserDetail(userId, txReq);
    if (!existing) throw new NotFoundError('User not found');

    const nextUsername = data.username.trim();
    if (nextUsername.toLowerCase() !== existing.Username.toLowerCase()) {
      await assertUsernameAvailable(nextUsername, userId, txReq);
    }

    let nextRoleId = existing.RoleId;
    let nextDeptId = data.departmentId !== undefined ? parsePositiveInt(data.departmentId) : existing.DepartmentId;

    if (existing.UserType === USER_TYPES.SUPER_ADMIN) {
      nextDeptId = null;
    } else {
      if (data.roleId !== undefined && data.roleId !== null) {
        const role = await resolveRoleForCollegeUser(existing.CollegeId, existing.UserType, parsePositiveInt(data.roleId), txReq);
        nextRoleId = role.RoleId;
      }
      if (nextDeptId) {
        await assertIdsInCollege(existing.CollegeId, 'Departments', [nextDeptId], txReq);
      }
    }

    const updatedRes = await executeQuery(
      `UPDATE dbo.Users
       SET Username = @Username,
           FullName = @FullName,
           Email = @Email,
           Phone = @Phone,
           RoleId = @RoleId,
           DepartmentId = @DepartmentId,
           UpdatedAt = SYSUTCDATETIME()
       OUTPUT INSERTED.UserId
       WHERE UserId = @UserId AND IsDeleted = 0`,
      [
        { name: 'UserId', type: sql.Int, value: userId },
        { name: 'Username', type: sql.NVarChar(100), value: nextUsername },
        { name: 'FullName', type: sql.NVarChar(150), value: data.fullName.trim() },
        { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
        { name: 'Phone', type: sql.NVarChar(30), value: data.phone || null },
        { name: 'RoleId', type: sql.Int, value: nextRoleId },
        { name: 'DepartmentId', type: sql.Int, value: nextDeptId },
      ],
      txReq
    );
    if (!updatedRes.recordset.length) throw new NotFoundError('User not found');

    // Keep linked Staff profile synced
    if (existing.StaffId) {
      await executeQuery(
        `UPDATE dbo.Staff
         SET FullName = @FullName,
             Email = @Email,
             Phone = @Phone,
             DepartmentId = COALESCE(@DepartmentId, DepartmentId),
             UpdatedAt = SYSUTCDATETIME()
         WHERE StaffId = @StaffId AND CollegeId = @CollegeId AND IsDeleted = 0`,
        [
          { name: 'StaffId', type: sql.Int, value: existing.StaffId },
          { name: 'CollegeId', type: sql.Int, value: existing.CollegeId },
          { name: 'FullName', type: sql.NVarChar(150), value: data.fullName.trim() },
          { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
          { name: 'Phone', type: sql.NVarChar(30), value: data.phone || null },
          { name: 'DepartmentId', type: sql.Int, value: nextDeptId },
        ],
        txReq
      );
    }

    // Keep linked Student profile contact info synced
    if (existing.StudentId) {
      await executeQuery(
        `UPDATE dbo.Students
         SET StudentName = @FullName,
             Email = @Email,
             MobileNumber = COALESCE(@Phone, MobileNumber),
             UpdatedAt = SYSUTCDATETIME()
         WHERE StudentId = @StudentId AND CollegeId = @CollegeId AND IsDeleted = 0`,
        [
          { name: 'StudentId', type: sql.Int, value: existing.StudentId },
          { name: 'CollegeId', type: sql.Int, value: existing.CollegeId },
          { name: 'FullName', type: sql.NVarChar(150), value: data.fullName.trim() },
          { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
          { name: 'Phone', type: sql.NVarChar(30), value: data.phone || null },
        ],
        txReq
      );
    }

    if (nextRoleId !== existing.RoleId) {
      await rbacRepo.insertPermissionHistory(
        {
          collegeId: existing.CollegeId || null,
          targetType: 'USER',
          targetId: userId,
          permissionKey: 'ROLE_CHANGE',
          oldValue: String(existing.RoleId ?? ''),
          newValue: String(nextRoleId ?? ''),
          changedBy: actorUser.userId,
          remarks: 'Updated via Global User Management',
        },
        txReq
      );
    }

    await auditRepo.logActivity(
      {
        collegeId: existing.CollegeId || null,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.SUPER_ADMIN,
        actionType: 'UPDATE_GLOBAL_USER',
        entityType: 'Users',
        entityId: userId,
        oldValues: {
          username: existing.Username,
          fullName: existing.FullName,
          email: existing.Email,
          roleId: existing.RoleId,
          departmentId: existing.DepartmentId,
        },
        newValues: {
          username: nextUsername,
          fullName: data.fullName.trim(),
          email: data.email || null,
          roleId: nextRoleId,
          departmentId: nextDeptId,
        },
      },
      txReq
    );

    return collegeRepo.findGlobalUserDetail(userId, txReq);
  });
}

async function updateUserStatus(userId, data, actorUser) {
  return withTransaction(async (txReq) => {
    const existing = await collegeRepo.findGlobalUserDetail(userId, txReq);
    if (!existing) throw new NotFoundError('User not found');

    const action = data.action ? String(data.action).toUpperCase() : null;
    let nextIsActive = Boolean(existing.IsActive);
    let nextIsLocked = Boolean(existing.IsLocked);
    let actionType = 'UPDATE_USER_STATUS';

    if (action === 'UNLOCK') {
      nextIsLocked = false;
      actionType = 'UNLOCK_USER';
    } else if (action === 'ACTIVATE') {
      nextIsActive = true;
      nextIsLocked = false;
      actionType = 'ACTIVATE_USER';
    } else if (action === 'DEACTIVATE') {
      nextIsActive = false;
      actionType = 'DEACTIVATE_USER';
    } else {
      if (data.isActive !== undefined) {
        nextIsActive = Boolean(data.isActive);
        actionType = nextIsActive ? 'ACTIVATE_USER' : 'DEACTIVATE_USER';
      }
      if (data.isLocked !== undefined) {
        nextIsLocked = Boolean(data.isLocked);
        if (!nextIsLocked && data.isActive === undefined) actionType = 'UNLOCK_USER';
      }
    }

    if (existing.UserId === actorUser.userId && (!nextIsActive || nextIsLocked)) {
      throw new BadRequestError('You cannot deactivate or lock your own active Super Admin account');
    }

    await executeQuery(
      `UPDATE dbo.Users
       SET IsActive = @IsActive, IsLocked = @IsLocked, UpdatedAt = SYSUTCDATETIME()
       WHERE UserId = @UserId AND IsDeleted = 0`,
      [
        { name: 'UserId', type: sql.Int, value: userId },
        { name: 'IsActive', type: sql.Bit, value: nextIsActive ? 1 : 0 },
        { name: 'IsLocked', type: sql.Bit, value: nextIsLocked ? 1 : 0 },
      ],
      txReq
    );

    let sessionsRevoked = 0;
    if (!nextIsActive || nextIsLocked) {
      sessionsRevoked = await collegeRepo.revokeUserSessions(existing.CollegeId || null, userId, txReq);
    }

    await auditRepo.logActivity(
      {
        collegeId: existing.CollegeId || null,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.SUPER_ADMIN,
        actionType,
        entityType: 'Users',
        entityId: userId,
        oldValues: { isActive: Boolean(existing.IsActive), isLocked: Boolean(existing.IsLocked) },
        newValues: { isActive: nextIsActive, isLocked: nextIsLocked, sessionsRevoked },
      },
      txReq
    );

    const updated = await collegeRepo.findGlobalUserDetail(userId, txReq);
    return { ...updated, sessionsRevoked };
  });
}

async function resetUserPassword(userId, newPassword, actorUser) {
  const rawPass = newPassword || generateTempPassword(12);
  const { targetUser, sessionsRevoked } = await withTransaction(async (txReq) => {
    const user = await collegeRepo.findGlobalUserDetail(userId, txReq);
    if (!user) throw new NotFoundError('User not found');

    const hash = await hashPassword(rawPass);
    const ok = await collegeRepo.resetUserPassword(user.CollegeId || null, userId, hash, txReq);
    if (!ok) throw new NotFoundError('User not found');

    const revoked = await collegeRepo.revokeUserSessions(user.CollegeId || null, userId, txReq);

    await auditRepo.logActivity(
      {
        collegeId: user.CollegeId || null,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.SUPER_ADMIN,
        actionType: 'RESET_PASSWORD',
        entityType: 'Users',
        entityId: userId,
        newValues: { mustChangePassword: true, sessionsRevoked: revoked },
      },
      txReq
    );

    return { targetUser: user, sessionsRevoked: revoked };
  });

  const emailDelivery = await sendUserCredentialsEmail({
    college: { CollegeCode: targetUser.CollegeCode, Name: targetUser.CollegeName },
    user: targetUser,
    rawPassword: rawPass,
    isReset: true,
    isCustomPassword: Boolean(newPassword),
  });

  return {
    userId: targetUser.UserId,
    username: targetUser.Username,
    email: targetUser.Email,
    mustChangePassword: true,
    sessionsRevoked,
    temporaryPassword: newPassword ? undefined : rawPass,
    emailDelivery,
  };
}

async function listUserSessions(userId) {
  const user = await collegeRepo.findGlobalUserDetail(userId);
  if (!user) throw new NotFoundError('User not found');
  return collegeRepo.listUserActiveSessions(userId);
}

async function revokeUserSession(userId, sessionId, actorUser) {
  const user = await collegeRepo.findGlobalUserDetail(userId);
  if (!user) throw new NotFoundError('User not found');

  const ok = await collegeRepo.revokeSingleUserSession(userId, sessionId);
  if (!ok) throw new NotFoundError('Active session not found');

  await auditRepo.logActivity({
    collegeId: user.CollegeId || null,
    userId: actorUser.userId,
    moduleCode: MODULE_CODES.SUPER_ADMIN,
    actionType: 'REVOKE_SESSION',
    entityType: 'UserSessions',
    entityId: sessionId,
    newValues: { targetUserId: userId },
  });

  return { revoked: true, sessionId };
}

async function revokeAllUserSessions(userId, actorUser) {
  const user = await collegeRepo.findGlobalUserDetail(userId);
  if (!user) throw new NotFoundError('User not found');

  const revokedCount = await collegeRepo.revokeUserSessions(user.CollegeId || null, userId);

  await auditRepo.logActivity({
    collegeId: user.CollegeId || null,
    userId: actorUser.userId,
    moduleCode: MODULE_CODES.SUPER_ADMIN,
    actionType: 'REVOKE_ALL_SESSIONS',
    entityType: 'UserSessions',
    entityId: userId,
    newValues: { targetUserId: userId, revokedCount },
  });

  return { revokedCount };
}

async function getUserLoginHistory(userId, { offset = 0, limit = 25 } = {}) {
  const user = await collegeRepo.findGlobalUserDetail(userId);
  if (!user) throw new NotFoundError('User not found');
  return auditRepo.listLoginHistory({ userId, username: user.Username, offset, limit });
}

module.exports = {
  getFilterOptions,
  listUsers,
  getUserDetail,
  createUser,
  updateUser,
  updateUserStatus,
  resetUserPassword,
  listUserSessions,
  revokeUserSession,
  revokeAllUserSessions,
  getUserLoginHistory,
};
