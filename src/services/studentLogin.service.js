const crypto = require('crypto');
const { sql, executeQuery } = require('../database/queryExecutor');
const { withTransaction } = require('../database/transaction');
const STUDENT_LOGIN_SQL = require('../sql/studentLogin.sql');
const collegeRepo = require('../repositories/college.repository');
const auditRepo = require('../repositories/audit.repository');
const { sendBrandedEmailAsync } = require('./email.service');
const { hashPassword, generateTempPassword } = require('../utils/password.util');
const { assertIdsInCollege } = require('../utils/tenantGuard.util');
const { generateExcelBuffer } = require('../utils/excel.util');
const { BadRequestError } = require('../utils/appError');
const { MODULE_CODES, USER_TYPES } = require('../config/constants');

const CHUNK_SIZE = 25;

function parsePositiveInt(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function normalizeStudentIds(studentIds) {
  if (!Array.isArray(studentIds) || studentIds.length === 0) return [];
  const unique = new Set();
  for (const id of studentIds) {
    const n = parsePositiveInt(id);
    if (n) unique.add(n);
  }
  return Array.from(unique);
}

function normalizeFilters(raw = {}) {
  return {
    sessionId: parsePositiveInt(raw.sessionId),
    batchId: parsePositiveInt(raw.batchId),
    admissionBatch: raw.admissionBatch ? String(raw.admissionBatch).trim() || null : null,
    courseId: parsePositiveInt(raw.courseId),
    departmentId: parsePositiveInt(raw.departmentId),
    classId: parsePositiveInt(raw.classId),
    semesterId: parsePositiveInt(raw.semesterId),
    sectionId: parsePositiveInt(raw.sectionId),
    status: raw.status ? String(raw.status).trim() || null : null,
    loginStatus: raw.loginStatus ? String(raw.loginStatus).trim() || null : null,
    search: raw.search ? String(raw.search).trim() || null : null,
  };
}

async function validateFilterRelationships(collegeId, filters) {
  if (filters.sessionId) await assertIdsInCollege(collegeId, 'AcademicSessions', [filters.sessionId]);
  if (filters.batchId) await assertIdsInCollege(collegeId, 'Batches', [filters.batchId]);
  if (filters.courseId) await assertIdsInCollege(collegeId, 'Courses', [filters.courseId]);
  if (filters.departmentId) await assertIdsInCollege(collegeId, 'Departments', [filters.departmentId]);
  if (filters.classId) await assertIdsInCollege(collegeId, 'Classes', [filters.classId]);
  if (filters.semesterId) await assertIdsInCollege(collegeId, 'Semesters', [filters.semesterId]);
  if (filters.sectionId) await assertIdsInCollege(collegeId, 'Sections', [filters.sectionId]);
}

function buildSqlParams(collegeId, filters, studentIdsCsv = null) {
  return [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SessionId', type: sql.Int, value: filters.sessionId },
    { name: 'BatchId', type: sql.Int, value: filters.batchId },
    { name: 'AdmissionBatch', type: sql.NVarChar(50), value: filters.admissionBatch },
    { name: 'CourseId', type: sql.Int, value: filters.courseId },
    { name: 'DepartmentId', type: sql.Int, value: filters.departmentId },
    { name: 'ClassId', type: sql.Int, value: filters.classId },
    { name: 'SemesterId', type: sql.Int, value: filters.semesterId },
    { name: 'SectionId', type: sql.Int, value: filters.sectionId },
    { name: 'Status', type: sql.NVarChar(20), value: filters.status },
    { name: 'LoginStatus', type: sql.NVarChar(20), value: filters.loginStatus },
    { name: 'Search', type: sql.NVarChar(100), value: filters.search },
    { name: 'StudentIdsCsv', type: sql.NVarChar(sql.MAX), value: studentIdsCsv },
  ];
}

function resolveScope(mode, filters, studentIds) {
  const validModes = ['SELECTED', 'FILTERED', 'BATCH', 'SESSION', 'CLASS_SECTION'];
  const normalizedMode = String(mode || 'FILTERED').toUpperCase();
  if (!validModes.includes(normalizedMode)) {
    throw new BadRequestError(`Unsupported bulk mode "${mode}". Allowed: ${validModes.join(', ')}`);
  }

  let effectiveFilters = { ...filters };
  let studentIdsCsv = null;

  if (normalizedMode === 'SELECTED') {
    const cleanIds = normalizeStudentIds(studentIds);
    if (cleanIds.length === 0) {
      throw new BadRequestError('Please select at least one student for selected action');
    }
    effectiveFilters = normalizeFilters({});
    studentIdsCsv = cleanIds.join(',');
  } else if (normalizedMode === 'BATCH') {
    if (!effectiveFilters.admissionBatch && !effectiveFilters.batchId) {
      throw new BadRequestError('Batch or Admission Batch is required for batch-wise operation');
    }
    effectiveFilters = {
      ...normalizeFilters({}),
      sessionId: effectiveFilters.sessionId,
      batchId: effectiveFilters.batchId,
      admissionBatch: effectiveFilters.admissionBatch,
    };
  } else if (normalizedMode === 'SESSION') {
    if (!effectiveFilters.sessionId) {
      throw new BadRequestError('Academic Session is required for session-wise operation');
    }
    effectiveFilters = {
      ...normalizeFilters({}),
      sessionId: effectiveFilters.sessionId,
    };
  } else if (normalizedMode === 'CLASS_SECTION') {
    if (!effectiveFilters.classId) {
      throw new BadRequestError('Class is required for class/section operation');
    }
    effectiveFilters = {
      ...normalizeFilters({}),
      sessionId: effectiveFilters.sessionId,
      classId: effectiveFilters.classId,
      semesterId: effectiveFilters.semesterId,
      sectionId: effectiveFilters.sectionId,
    };
  }

  return { mode: normalizedMode, effectiveFilters, studentIdsCsv };
}

async function listStudentLogins(collegeId, rawFilters, { offset = 0, limit = 25 } = {}) {
  const filters = normalizeFilters(rawFilters);
  await validateFilterRelationships(collegeId, filters);
  const res = await executeQuery(STUDENT_LOGIN_SQL.LIST_STUDENTS, [
    ...buildSqlParams(collegeId, filters, null),
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

async function getBatchOptions(collegeId) {
  const res = await executeQuery(STUDENT_LOGIN_SQL.LIST_DISTINCT_BATCHES, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.recordset.map((r) => r.AdmissionBatch);
}

async function previewBulkOperation(collegeId, { mode = 'FILTERED', operationType = 'GENERATE', filters = {}, studentIds = [] }) {
  const normalizedFilters = normalizeFilters(filters);
  await validateFilterRelationships(collegeId, normalizedFilters);
  const { mode: resolvedMode, effectiveFilters, studentIdsCsv } = resolveScope(mode, normalizedFilters, studentIds);

  const [summaryRes, college] = await Promise.all([
    executeQuery(STUDENT_LOGIN_SQL.SUMMARY_FOR_SCOPE, buildSqlParams(collegeId, effectiveFilters, studentIdsCsv)),
    collegeRepo.findCollegeById(collegeId),
  ]);

  const summary = summaryRes.recordset[0] || { TotalMatched: 0, ExistingLogins: 0, WithoutLogins: 0 };
  const op = String(operationType || 'GENERATE').toUpperCase();
  const eligibleForAction = op === 'RESET_PASSWORD' ? Number(summary.ExistingLogins || 0) : Number(summary.WithoutLogins || 0);

  return {
    mode: resolvedMode,
    operationType: op,
    collegeCode: college?.CollegeCode || '',
    totalMatched: Number(summary.TotalMatched || 0),
    existingLogins: Number(summary.ExistingLogins || 0),
    withoutLogins: Number(summary.WithoutLogins || 0),
    eligibleForAction,
  };
}

async function resolveUniqueStudentUsername(collegePrefix, student, allocatedSet, txReq) {
  const rawAdm = String(student.AdmissionNo || student.RollNo || `stu${student.StudentId}`);
  const cleanAdm = rawAdm.toLowerCase().replace(/[^a-z0-9._-]/g, '_');
  const candidates = [
    `${collegePrefix}.${cleanAdm}`.slice(0, 95),
    `${collegePrefix}.${cleanAdm}_${student.StudentId}`.slice(0, 95),
  ];

  for (const candidate of candidates) {
    if (allocatedSet.has(candidate)) continue;
    const dup = await executeQuery(
      `SELECT TOP 1 UserId FROM dbo.Users WHERE Username = @Username AND IsDeleted = 0`,
      [{ name: 'Username', type: sql.NVarChar(100), value: candidate }],
      txReq
    );
    if (!dup.recordset.length) {
      allocatedSet.add(candidate);
      return candidate;
    }
  }

  for (let i = 0; i < 8; i += 1) {
    const suffix = crypto.randomBytes(2).toString('hex');
    const candidate = `${collegePrefix}.${cleanAdm}_${student.StudentId}_${suffix}`.slice(0, 95);
    if (allocatedSet.has(candidate)) continue;
    const dup = await executeQuery(
      `SELECT TOP 1 UserId FROM dbo.Users WHERE Username = @Username AND IsDeleted = 0`,
      [{ name: 'Username', type: sql.NVarChar(100), value: candidate }],
      txReq
    );
    if (!dup.recordset.length) {
      allocatedSet.add(candidate);
      return candidate;
    }
  }

  throw new Error(`Unable to allocate unique username for student ${student.AdmissionNo}`);
}

async function provisionSingleStudentInTx(collegeId, collegePrefix, roleId, item, allocatedSet, actorUser, txReq, hooks = {}) {
  if (typeof hooks.beforeStudentProvision === 'function') {
    await hooks.beforeStudentProvision(item.student);
  }

  const username = await resolveUniqueStudentUsername(collegePrefix, item.student, allocatedSet, txReq);
  const cleanEmail = item.student.Email ? String(item.student.Email).trim().toLowerCase() : null;

  const user = await collegeRepo.createUserAccount(
    {
      collegeId,
      username,
      email: cleanEmail,
      fullName: item.student.StudentName,
      phone: item.student.MobileNumber,
      passwordHash: item.passwordHash,
      userType: USER_TYPES.STUDENT,
      roleId,
      departmentId: item.student.DepartmentId || null,
      mustChangePassword: true,
      createdBy: actorUser.userId,
    },
    txReq
  );

  const linkRes = await executeQuery(
    STUDENT_LOGIN_SQL.LINK_USER_TO_STUDENT,
    [
      { name: 'StudentId', type: sql.Int, value: item.student.StudentId },
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'UserId', type: sql.Int, value: user.UserId },
    ],
    txReq
  );

  if (!linkRes.recordset.length) {
    throw new Error('Student already has a linked login account');
  }

  return {
    userId: user.UserId,
    username,
  };
}

async function dispatchCredentialEmails(collegeId, createdRows, templateCode, sendEmails) {
  const summary = { attempted: 0, queued: 0, skipped: 0, noEmail: 0, failed: 0 };
  if (!createdRows.length) return summary;

  for (const row of createdRows) {
    if (!sendEmails) {
      row.emailStatus = 'SKIPPED_BY_ADMIN';
      summary.skipped += 1;
      continue;
    }
    if (!row.email) {
      row.emailStatus = 'NO_EMAIL';
      summary.noEmail += 1;
      continue;
    }

    summary.attempted += 1;
    try {
      const dispatch = await sendBrandedEmailAsync({
        collegeId,
        userId: row.userId,
        to: row.email,
        templateCode,
        templateData:
          templateCode === 'PASSWORD_RESET'
            ? {
              username: row.username,
              fullName: row.studentName,
              temporaryPassword: row.temporaryPassword,
            }
            : {
              studentName: row.studentName,
              collegeCode: row.collegeCode,
              username: row.username,
              temporaryPassword: row.temporaryPassword,
              admissionNo: row.admissionNo,
            },
      });
      if (dispatch?.queued) {
        row.emailStatus = 'QUEUED';
        summary.queued += 1;
      } else {
        row.emailStatus = dispatch?.status || 'SKIPPED';
        summary.skipped += 1;
      }
    } catch (err) {
      row.emailStatus = 'FAILED';
      row.emailError = err.message;
      summary.failed += 1;
    }
  }
  return summary;
}

function sanitizeCredentialRowForResponse(row) {
  const { userId, ...safeRow } = row;
  return safeRow;
}

async function bulkGenerateLogins(collegeId, payload, actorUser, hooks = {}) {
  const { mode = 'FILTERED', filters = {}, studentIds = [], sendEmails = true } = payload || {};
  const normalizedFilters = normalizeFilters(filters);
  await validateFilterRelationships(collegeId, normalizedFilters);
  const { mode: resolvedMode, effectiveFilters, studentIdsCsv } = resolveScope(mode, normalizedFilters, studentIds);

  const [targetRes, college, roleRes] = await Promise.all([
    executeQuery(STUDENT_LOGIN_SQL.FIND_TARGET_STUDENTS, buildSqlParams(collegeId, effectiveFilters, studentIdsCsv)),
    collegeRepo.findCollegeById(collegeId),
    executeQuery(`SELECT TOP 1 RoleId FROM dbo.Roles WHERE CollegeId IS NULL AND RoleCode = N'STUDENT' AND IsDeleted = 0`, []),
  ]);

  const allTargets = targetRes.recordset;
  if (!allTargets.length) {
    throw new BadRequestError('No matching students found in your college for the selected criteria');
  }

  const collegeCode = college?.CollegeCode || `C${collegeId}`;
  const collegePrefix = collegeCode.toLowerCase().replace(/[^a-z0-9._-]/g, '') || `c${collegeId}`;
  const studentRoleId = roleRes.recordset[0]?.RoleId || null;

  const existingStudents = [];
  const pendingStudents = [];
  for (const s of allTargets) {
    if (s.UserId && s.LinkedActiveUserId) {
      existingStudents.push(s);
    } else {
      pendingStudents.push(s);
    }
  }

  const allocatedSet = new Set();
  const createdEntries = [];
  const failedEntries = [];
  const skippedEntries = existingStudents.map((s) => ({
    studentId: s.StudentId,
    studentName: s.StudentName,
    admissionNo: s.AdmissionNo,
    rollNo: s.RollNo || '',
    collegeCode,
    username: s.Username,
    temporaryPassword: null,
    status: 'SKIPPED_EXISTING',
    emailStatus: 'NOT_APPLICABLE',
    email: s.Email || null,
  }));

  const chunkSize = hooks.chunkSize && hooks.chunkSize > 0 ? hooks.chunkSize : CHUNK_SIZE;
  for (let i = 0; i < pendingStudents.length; i += chunkSize) {
    const slice = pendingStudents.slice(i, i + chunkSize);
    const preparedChunk = [];
    for (const student of slice) {
      const tempPassword = generateTempPassword(12);
      const passwordHash = await hashPassword(tempPassword);
      preparedChunk.push({ student, tempPassword, passwordHash });
    }

    const chunkResults = [];
    const chunkSet = new Set(allocatedSet);
    try {
      await withTransaction(async (txReq) => {
        for (const item of preparedChunk) {
          const provisioned = await provisionSingleStudentInTx(
            collegeId,
            collegePrefix,
            studentRoleId,
            item,
            chunkSet,
            actorUser,
            txReq,
            hooks
          );
          chunkResults.push({ item, provisioned });
        }
      });
      for (const u of chunkSet) allocatedSet.add(u);
      for (const { item, provisioned } of chunkResults) {
        createdEntries.push({
          userId: provisioned.userId,
          studentId: item.student.StudentId,
          studentName: item.student.StudentName,
          admissionNo: item.student.AdmissionNo,
          rollNo: item.student.RollNo || '',
          collegeCode,
          username: provisioned.username,
          temporaryPassword: item.tempPassword,
          status: 'CREATED',
          emailStatus: 'PENDING',
          email: item.student.Email || null,
        });
      }
    } catch (_chunkErr) {
      // Fallback: isolate per-student transactions within this failed chunk so valid students still succeed
      for (const item of preparedChunk) {
        const singleSet = new Set(allocatedSet);
        try {
          const provisioned = await withTransaction((txReq) =>
            provisionSingleStudentInTx(
              collegeId,
              collegePrefix,
              studentRoleId,
              item,
              singleSet,
              actorUser,
              txReq,
              hooks
            )
          );
          allocatedSet.add(provisioned.username);
          createdEntries.push({
            userId: provisioned.userId,
            studentId: item.student.StudentId,
            studentName: item.student.StudentName,
            admissionNo: item.student.AdmissionNo,
            rollNo: item.student.RollNo || '',
            collegeCode,
            username: provisioned.username,
            temporaryPassword: item.tempPassword,
            status: 'CREATED',
            emailStatus: 'PENDING',
            email: item.student.Email || null,
          });
        } catch (itemErr) {
          failedEntries.push({
            studentId: item.student.StudentId,
            studentName: item.student.StudentName,
            admissionNo: item.student.AdmissionNo,
            rollNo: item.student.RollNo || '',
            collegeCode,
            username: null,
            temporaryPassword: null,
            status: 'FAILED',
            emailStatus: 'FAILED',
            error: itemErr.message || 'Account creation failed',
          });
        }
      }
    }
  }

  const emailSummary = await dispatchCredentialEmails(collegeId, createdEntries, 'STUDENT_ACCOUNT_CREDENTIALS', sendEmails);

  await auditRepo.logActivity({
    collegeId,
    userId: actorUser.userId,
    moduleCode: MODULE_CODES.STUDENT,
    actionType: 'BULK_GENERATE_STUDENT_LOGINS',
    entityType: 'Students',
    newValues: {
      mode: resolvedMode,
      totalTargeted: allTargets.length,
      createdCount: createdEntries.length,
      skippedExistingCount: skippedEntries.length,
      failedCount: failedEntries.length,
      createdStudentIds: createdEntries.map((c) => c.studentId),
    },
  });

  return {
    operationType: 'GENERATE',
    mode: resolvedMode,
    collegeCode,
    totalTargeted: allTargets.length,
    createdCount: createdEntries.length,
    skippedExistingCount: skippedEntries.length,
    failedCount: failedEntries.length,
    failedStudentIds: failedEntries.map((f) => f.studentId),
    emailSummary,
    credentialsReport: [
      ...createdEntries.map(sanitizeCredentialRowForResponse),
      ...skippedEntries,
      ...failedEntries,
    ],
  };
}

async function bulkResetPasswords(collegeId, payload, actorUser) {
  const { mode = 'SELECTED', filters = {}, studentIds = [], sendEmails = true } = payload || {};
  const normalizedMode = String(mode || 'SELECTED').toUpperCase();
  if (!['SELECTED', 'BATCH'].includes(normalizedMode)) {
    throw new BadRequestError('Password reset supports SELECTED or BATCH mode');
  }
  const normalizedFilters = normalizeFilters(filters);
  await validateFilterRelationships(collegeId, normalizedFilters);
  const { effectiveFilters, studentIdsCsv } = resolveScope(normalizedMode, normalizedFilters, studentIds);

  const [targetRes, college] = await Promise.all([
    executeQuery(STUDENT_LOGIN_SQL.FIND_TARGET_STUDENTS, buildSqlParams(collegeId, effectiveFilters, studentIdsCsv)),
    collegeRepo.findCollegeById(collegeId),
  ]);

  const allTargets = targetRes.recordset;
  if (!allTargets.length) {
    throw new BadRequestError('No matching students found in your college');
  }

  const collegeCode = college?.CollegeCode || `C${collegeId}`;
  const withLogin = allTargets.filter((s) => s.UserId && s.LinkedActiveUserId);
  const withoutLogin = allTargets.filter((s) => !s.UserId || !s.LinkedActiveUserId);

  const resetEntries = [];
  const failedEntries = withoutLogin.map((s) => ({
    studentId: s.StudentId,
    studentName: s.StudentName,
    admissionNo: s.AdmissionNo,
    rollNo: s.RollNo || '',
    collegeCode,
    username: null,
    temporaryPassword: null,
    status: 'NO_LOGIN_ACCOUNT',
    emailStatus: 'NOT_APPLICABLE',
    error: 'Student does not have a login account yet',
  }));

  for (let i = 0; i < withLogin.length; i += CHUNK_SIZE) {
    const slice = withLogin.slice(i, i + CHUNK_SIZE);
    const prepared = [];
    for (const student of slice) {
      const tempPassword = generateTempPassword(12);
      const passwordHash = await hashPassword(tempPassword);
      prepared.push({ student, tempPassword, passwordHash });
    }

    try {
      await withTransaction(async (txReq) => {
        for (const item of prepared) {
          const ok = await collegeRepo.resetUserPassword(collegeId, item.student.UserId, item.passwordHash, txReq);
          if (!ok) throw new Error('Linked login user not found');
        }
      });
      for (const item of prepared) {
        resetEntries.push({
          userId: item.student.UserId,
          studentId: item.student.StudentId,
          studentName: item.student.StudentName,
          admissionNo: item.student.AdmissionNo,
          rollNo: item.student.RollNo || '',
          collegeCode,
          username: item.student.Username,
          temporaryPassword: item.tempPassword,
          status: 'PASSWORD_RESET',
          emailStatus: 'PENDING',
          email: item.student.Email || null,
        });
      }
    } catch (_err) {
      for (const item of prepared) {
        try {
          const ok = await withTransaction((txReq) =>
            collegeRepo.resetUserPassword(collegeId, item.student.UserId, item.passwordHash, txReq)
          );
          if (!ok) throw new Error('Linked login user not found');
          resetEntries.push({
            userId: item.student.UserId,
            studentId: item.student.StudentId,
            studentName: item.student.StudentName,
            admissionNo: item.student.AdmissionNo,
            rollNo: item.student.RollNo || '',
            collegeCode,
            username: item.student.Username,
            temporaryPassword: item.tempPassword,
            status: 'PASSWORD_RESET',
            emailStatus: 'PENDING',
            email: item.student.Email || null,
          });
        } catch (itemErr) {
          failedEntries.push({
            studentId: item.student.StudentId,
            studentName: item.student.StudentName,
            admissionNo: item.student.AdmissionNo,
            rollNo: item.student.RollNo || '',
            collegeCode,
            username: item.student.Username,
            temporaryPassword: null,
            status: 'FAILED',
            emailStatus: 'FAILED',
            error: itemErr.message,
          });
        }
      }
    }
  }

  const emailSummary = await dispatchCredentialEmails(collegeId, resetEntries, 'PASSWORD_RESET', sendEmails);

  await auditRepo.logActivity({
    collegeId,
    userId: actorUser.userId,
    moduleCode: MODULE_CODES.STUDENT,
    actionType: 'BULK_RESET_STUDENT_PASSWORDS',
    entityType: 'Students',
    newValues: {
      mode: normalizedMode,
      totalTargeted: allTargets.length,
      resetCount: resetEntries.length,
      failedCount: failedEntries.length,
      resetStudentIds: resetEntries.map((r) => r.studentId),
    },
  });

  return {
    operationType: 'RESET_PASSWORD',
    mode: normalizedMode,
    collegeCode,
    totalTargeted: allTargets.length,
    resetCount: resetEntries.length,
    failedCount: failedEntries.length,
    failedStudentIds: failedEntries.filter((f) => f.status === 'FAILED').map((f) => f.studentId),
    emailSummary,
    credentialsReport: [
      ...resetEntries.map(sanitizeCredentialRowForResponse),
      ...failedEntries,
    ],
  };
}

async function recordCredentialExportAudit(collegeId, { format, count, operationType }, actorUser) {
  await auditRepo.logActivity({
    collegeId,
    userId: actorUser.userId,
    moduleCode: MODULE_CODES.STUDENT,
    actionType: 'EXPORT_STUDENT_CREDENTIALS',
    entityType: 'Students',
    newValues: {
      format: String(format || 'CSV').toUpperCase(),
      operationType: operationType || 'GENERATE',
      recordCount: Number(count || 0),
    },
  });
}

async function exportCredentialsExcel(collegeId, { rows = [], operationType = 'GENERATE' }, actorUser) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new BadRequestError('No credential rows provided for export');
  }
  const safeRows = rows.map((r) => ({
    StudentName: r.studentName || '',
    AdmissionNo: r.admissionNo || '',
    RollNo: r.rollNo || '',
    CollegeCode: r.collegeCode || '',
    Username: r.username || '',
    TemporaryPassword: r.temporaryPassword || '',
    Status: r.status || '',
    EmailStatus: r.emailStatus || '',
  }));

  const buffer = await generateExcelBuffer({
    sheetName: 'Student Credentials',
    columns: [
      { header: 'Student Name', key: 'StudentName', width: 24 },
      { header: 'Admission Number', key: 'AdmissionNo', width: 20 },
      { header: 'Roll Number', key: 'RollNo', width: 16 },
      { header: 'College Code', key: 'CollegeCode', width: 14 },
      { header: 'Username', key: 'Username', width: 24 },
      { header: 'Temporary Password', key: 'TemporaryPassword', width: 20 },
      { header: 'Account Creation Status', key: 'Status', width: 20 },
      { header: 'Email Status', key: 'EmailStatus', width: 16 },
    ],
    rows: safeRows,
  });

  await recordCredentialExportAudit(collegeId, { format: 'EXCEL', count: safeRows.length, operationType }, actorUser);
  return buffer;
}

module.exports = {
  listStudentLogins,
  getBatchOptions,
  previewBulkOperation,
  bulkGenerateLogins,
  bulkResetPasswords,
  recordCredentialExportAudit,
  exportCredentialsExcel,
};
