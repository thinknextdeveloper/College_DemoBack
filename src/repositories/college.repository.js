const { sql, executeQuery } = require('../database/queryExecutor');
const COLLEGE_SQL = require('../sql/college.sql');

async function getSuperAdminOverview() {
  const res = await executeQuery(COLLEGE_SQL.GET_SUPER_ADMIN_OVERVIEW);
  return res.recordset[0];
}

async function getRoleWiseUsers() {
  const res = await executeQuery(COLLEGE_SQL.GET_ROLE_WISE_USERS);
  return res.recordset;
}

async function getModuleUsage() {
  const res = await executeQuery(COLLEGE_SQL.GET_MODULE_USAGE);
  return res.recordset;
}

async function getRecentPlatformActivities() {
  const res = await executeQuery(COLLEGE_SQL.GET_RECENT_PLATFORM_ACTIVITIES);
  return res.recordset;
}

async function listColleges({ status = null, search = null, offset = 0, limit = 20 }) {
  const res = await executeQuery(COLLEGE_SQL.LIST_COLLEGES_SUMMARY, [
    { name: 'Status', type: sql.NVarChar(20), value: status },
    { name: 'Search', type: sql.NVarChar(100), value: search },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

async function findCollegeById(collegeId, txReq = null) {
  const res = await executeQuery(
    COLLEGE_SQL.FIND_COLLEGE_BY_ID,
    [{ name: 'CollegeId', type: sql.Int, value: collegeId }],
    txReq
  );
  return res.recordset[0] || null;
}

async function createCollege(data, createdBy, txReq = null) {
  const res = await executeQuery(
    COLLEGE_SQL.CREATE_COLLEGE,
    [
      { name: 'CollegeCode', type: sql.NVarChar(30), value: data.collegeCode.toUpperCase() },
      { name: 'Name', type: sql.NVarChar(200), value: data.name },
      { name: 'ShortName', type: sql.NVarChar(50), value: data.shortName || null },
      { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
      { name: 'Phone', type: sql.NVarChar(30), value: data.phone || null },
      { name: 'Website', type: sql.NVarChar(200), value: data.website || null },
      { name: 'Address', type: sql.NVarChar(500), value: data.address || null },
      { name: 'City', type: sql.NVarChar(100), value: data.city || null },
      { name: 'State', type: sql.NVarChar(100), value: data.state || null },
      { name: 'Country', type: sql.NVarChar(100), value: data.country || 'India' },
      { name: 'Status', type: sql.NVarChar(20), value: data.status || 'ACTIVE' },
      { name: 'CreatedBy', type: sql.Int, value: createdBy },
    ],
    txReq
  );
  const college = res.recordset[0];
  await executeQuery(COLLEGE_SQL.INIT_COLLEGE_SETTINGS, [{ name: 'CollegeId', type: sql.Int, value: college.CollegeId }], txReq);
  await executeQuery(
    COLLEGE_SQL.INIT_COLLEGE_MODULES,
    [
      { name: 'CollegeId', type: sql.Int, value: college.CollegeId },
      { name: 'UpdatedBy', type: sql.Int, value: createdBy },
    ],
    txReq
  );
  return college;
}

async function updateCollege(collegeId, data) {
  const res = await executeQuery(COLLEGE_SQL.UPDATE_COLLEGE, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Name', type: sql.NVarChar(200), value: data.name },
    { name: 'ShortName', type: sql.NVarChar(50), value: data.shortName || null },
    { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
    { name: 'Phone', type: sql.NVarChar(30), value: data.phone || null },
    { name: 'Website', type: sql.NVarChar(200), value: data.website || null },
    { name: 'Address', type: sql.NVarChar(500), value: data.address || null },
    { name: 'City', type: sql.NVarChar(100), value: data.city || null },
    { name: 'State', type: sql.NVarChar(100), value: data.state || null },
    { name: 'Country', type: sql.NVarChar(100), value: data.country || 'India' },
    { name: 'Status', type: sql.NVarChar(20), value: data.status || 'ACTIVE' },
  ]);
  return res.recordset[0] || null;
}

async function updateCollegeStatus(collegeId, status) {
  const res = await executeQuery(COLLEGE_SQL.UPDATE_COLLEGE_STATUS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Status', type: sql.NVarChar(20), value: status },
  ]);
  return res.recordset[0] || null;
}

async function softDeleteCollege(collegeId) {
  const res = await executeQuery(COLLEGE_SQL.SOFT_DELETE_COLLEGE, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.rowsAffected[0] > 0;
}

async function updateCollegeSettings(collegeId, data) {
  const res = await executeQuery(COLLEGE_SQL.UPDATE_COLLEGE_SETTINGS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'EnquiryNoFormat', type: sql.NVarChar(100), value: data.enquiryNoFormat || 'ENQ-{YYYY}-{SEQ}' },
    { name: 'RegistrationNoFormat', type: sql.NVarChar(100), value: data.registrationNoFormat || 'REG-{YYYY}-{SEQ}' },
    { name: 'AdmissionNoFormat', type: sql.NVarChar(100), value: data.admissionNoFormat || 'ADM-{YYYY}-{SEQ}' },
    { name: 'StaffIdFormat', type: sql.NVarChar(100), value: data.staffIdFormat || 'STF-{YYYY}-{SEQ}' },
    { name: 'RollNoFormat', type: sql.NVarChar(100), value: data.rollNoFormat || '{COURSE}-{YEAR}-{SEQ}' },
    { name: 'LowAttendanceThreshold', type: sql.Decimal(5, 2), value: data.lowAttendanceThreshold ?? 75 },
    { name: 'GradingScaleJson', type: sql.NVarChar(sql.MAX), value: data.gradingScale ? JSON.stringify(data.gradingScale) : null },
    { name: 'CustomDashboardWidgetsJson', type: sql.NVarChar(sql.MAX), value: data.customDashboardWidgets ? JSON.stringify(data.customDashboardWidgets) : null },
    { name: 'EmailSenderName', type: sql.NVarChar(150), value: data.emailSenderName || null },
    { name: 'EmailFromAddress', type: sql.NVarChar(200), value: data.emailFromAddress || null },
    { name: 'EmailReplyTo', type: sql.NVarChar(200), value: data.emailReplyTo || null },
    { name: 'EmailBrandColor', type: sql.NVarChar(20), value: data.emailBrandColor || '#1e3a8a' },
    { name: 'EmailFooterText', type: sql.NVarChar(400), value: data.emailFooterText || null },
  ]);
  return res.recordset[0] || null;
}

async function listGlobalUsers({
  collegeId = null,
  userType = null,
  roleId = null,
  departmentId = null,
  courseId = null,
  sessionId = null,
  batchId = null,
  admissionBatch = null,
  status = null,
  search = null,
  offset = 0,
  limit = 20,
}) {
  const res = await executeQuery(COLLEGE_SQL.LIST_GLOBAL_USERS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'UserType', type: sql.NVarChar(30), value: userType },
    { name: 'RoleId', type: sql.Int, value: roleId },
    { name: 'DepartmentId', type: sql.Int, value: departmentId },
    { name: 'CourseId', type: sql.Int, value: courseId },
    { name: 'SessionId', type: sql.Int, value: sessionId },
    { name: 'BatchId', type: sql.Int, value: batchId },
    { name: 'AdmissionBatch', type: sql.NVarChar(50), value: admissionBatch },
    { name: 'Status', type: sql.NVarChar(20), value: status },
    { name: 'Search', type: sql.NVarChar(100), value: search },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

async function findGlobalUserDetail(userId, txReq = null) {
  const res = await executeQuery(
    COLLEGE_SQL.FIND_GLOBAL_USER_DETAIL,
    [{ name: 'UserId', type: sql.Int, value: userId }],
    txReq
  );
  return res.recordset[0] || null;
}

async function listUserActiveSessions(userId) {
  const res = await executeQuery(COLLEGE_SQL.LIST_USER_ACTIVE_SESSIONS, [
    { name: 'UserId', type: sql.Int, value: userId },
  ]);
  return res.recordset;
}

async function revokeSingleUserSession(userId, sessionId, txReq = null) {
  const res = await executeQuery(
    COLLEGE_SQL.REVOKE_SINGLE_USER_SESSION,
    [
      { name: 'UserId', type: sql.Int, value: userId },
      { name: 'SessionId', type: sql.UniqueIdentifier, value: sessionId },
    ],
    txReq
  );
  return res.rowsAffected[0] > 0;
}

async function listCollegeAdmins(collegeId, txReq = null) {
  const res = await executeQuery(
    COLLEGE_SQL.LIST_COLLEGE_ADMINS,
    [{ name: 'CollegeId', type: sql.Int, value: collegeId }],
    txReq
  );
  return res.recordset;
}

async function findCollegeAdminById(collegeId, userId, txReq = null) {
  const res = await executeQuery(
    COLLEGE_SQL.FIND_COLLEGE_ADMIN_BY_ID,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'UserId', type: sql.Int, value: userId },
    ],
    txReq
  );
  return res.recordset[0] || null;
}

async function updateCollegeAdmin(collegeId, userId, data, txReq = null) {
  const res = await executeQuery(
    COLLEGE_SQL.UPDATE_COLLEGE_ADMIN,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'UserId', type: sql.Int, value: userId },
      { name: 'Username', type: sql.NVarChar(100), value: data.username },
      { name: 'FullName', type: sql.NVarChar(150), value: data.fullName },
      { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
      { name: 'Phone', type: sql.NVarChar(30), value: data.phone || null },
    ],
    txReq
  );
  return res.recordset[0] || null;
}

async function updateCollegeAdminStatus(collegeId, userId, isActive, isLocked, txReq = null) {
  const res = await executeQuery(
    COLLEGE_SQL.UPDATE_COLLEGE_ADMIN_STATUS,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'UserId', type: sql.Int, value: userId },
      { name: 'IsActive', type: sql.Bit, value: isActive ? 1 : 0 },
      { name: 'IsLocked', type: sql.Bit, value: isLocked ? 1 : 0 },
    ],
    txReq
  );
  return res.recordset[0] || null;
}

async function revokeUserSessions(collegeId, userId, txReq = null) {
  const res = await executeQuery(
    COLLEGE_SQL.REVOKE_USER_SESSIONS,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId || null },
      { name: 'UserId', type: sql.Int, value: userId },
    ],
    txReq
  );
  return res.rowsAffected[0] || 0;
}

async function createUserAccount(data, txReq = null) {
  const res = await executeQuery(
    COLLEGE_SQL.CREATE_COLLEGE_USER,
    [
      { name: 'CollegeId', type: sql.Int, value: data.collegeId },
      { name: 'Username', type: sql.NVarChar(100), value: data.username },
      { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
      { name: 'FullName', type: sql.NVarChar(150), value: data.fullName },
      { name: 'Phone', type: sql.NVarChar(30), value: data.phone || null },
      { name: 'PasswordHash', type: sql.NVarChar(255), value: data.passwordHash },
      { name: 'UserType', type: sql.NVarChar(30), value: data.userType },
      { name: 'RoleId', type: sql.Int, value: data.roleId || null },
      { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
      { name: 'MustChangePassword', type: sql.Bit, value: data.mustChangePassword ? 1 : 0 },
      { name: 'CreatedBy', type: sql.Int, value: data.createdBy || null },
    ],
    txReq
  );
  return res.recordset[0];
}

async function resetUserPassword(collegeId, userId, passwordHash, txReq = null) {
  const res = await executeQuery(
    COLLEGE_SQL.RESET_USER_PASSWORD,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId || null },
      { name: 'UserId', type: sql.Int, value: userId },
      { name: 'PasswordHash', type: sql.NVarChar(255), value: passwordHash },
    ],
    txReq
  );
  return res.rowsAffected[0] > 0;
}

async function updateUserStatus(collegeId, userId, isActive, isLocked) {
  const res = await executeQuery(COLLEGE_SQL.UPDATE_USER_STATUS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    { name: 'UserId', type: sql.Int, value: userId },
    { name: 'IsActive', type: sql.Bit, value: isActive ? 1 : 0 },
    { name: 'IsLocked', type: sql.Bit, value: isLocked ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function listBackups(collegeId = null) {
  const res = await executeQuery(COLLEGE_SQL.LIST_BACKUPS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.recordset;
}

async function insertBackupHistory(data) {
  const res = await executeQuery(COLLEGE_SQL.INSERT_BACKUP_HISTORY, [
    { name: 'CollegeId', type: sql.Int, value: data.collegeId || null },
    { name: 'BackupType', type: sql.NVarChar(30), value: data.backupType },
    { name: 'FileName', type: sql.NVarChar(255), value: data.fileName },
    { name: 'FilePath', type: sql.NVarChar(500), value: data.filePath || null },
    { name: 'SizeBytes', type: sql.BigInt, value: data.sizeBytes || null },
    { name: 'Status', type: sql.NVarChar(20), value: data.status },
    { name: 'TriggeredByUserId', type: sql.Int, value: data.triggeredByUserId || null },
    { name: 'Notes', type: sql.NVarChar(500), value: data.notes || null },
  ]);
  return res.recordset[0];
}

async function getCollegeWiseReport() {
  const res = await executeQuery(COLLEGE_SQL.COLLEGE_WISE_REPORT);
  return res.recordset;
}

module.exports = {
  getSuperAdminOverview,
  getRoleWiseUsers,
  getModuleUsage,
  getRecentPlatformActivities,
  listColleges,
  findCollegeById,
  createCollege,
  updateCollege,
  updateCollegeStatus,
  softDeleteCollege,
  updateCollegeSettings,
  listGlobalUsers,
  findGlobalUserDetail,
  listUserActiveSessions,
  revokeSingleUserSession,
  listCollegeAdmins,
  findCollegeAdminById,
  updateCollegeAdmin,
  updateCollegeAdminStatus,
  revokeUserSessions,
  createUserAccount,
  resetUserPassword,
  updateUserStatus,
  listBackups,
  insertBackupHistory,
  getCollegeWiseReport,
};
