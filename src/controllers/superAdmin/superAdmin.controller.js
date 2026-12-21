const asyncHandler = require('../../utils/asyncHandler');
const collegeRepo = require('../../repositories/college.repository');
const collegeService = require('../../services/college.service');
const globalUserService = require('../../services/globalUser.service');
const rbacRepo = require('../../repositories/rbac.repository');
const auditRepo = require('../../repositories/audit.repository');
const emailRepo = require('../../repositories/email.repository');
const { parsePagination } = require('../../utils/pagination.util');
const { generateExcelBuffer } = require('../../utils/excel.util');
const { generateTableReportPdf } = require('../../utils/pdf.util');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError } = require('../../utils/appError');
const { MODULE_CODES } = require('../../config/constants');

const getDashboardOverview = asyncHandler(async (_req, res) => {
  const [overview, collegeReport, roleWiseUsers, moduleUsage, recentActivities] = await Promise.all([
    collegeRepo.getSuperAdminOverview(),
    collegeRepo.getCollegeWiseReport(),
    collegeRepo.getRoleWiseUsers(),
    collegeRepo.getModuleUsage(),
    collegeRepo.getRecentPlatformActivities(),
  ]);
  return sendSuccess(res, {
    data: { overview, collegesSummary: collegeReport, roleWiseUsers, moduleUsage, recentActivities },
  });
});

const listColleges = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await collegeRepo.listColleges({
    status: req.query.status || null,
    search: req.query.search || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const getCollegeById = asyncHandler(async (req, res) => {
  const college = await collegeRepo.findCollegeById(parseInt(req.params.collegeId, 10));
  if (!college) throw new NotFoundError('College not found');
  const modules = await rbacRepo.getEnabledModulesForCollege(college.CollegeId);
  return sendSuccess(res, { data: { ...college, modules } });
});

const createCollege = asyncHandler(async (req, res) => {
  const result = await collegeService.createCollegeWithOptionalAdmin(req.body, req.user);
  return sendCreated(res, result, 'College created successfully');
});

const updateCollege = asyncHandler(async (req, res) => {
  const collegeId = parseInt(req.params.collegeId, 10);
  const updated = await collegeRepo.updateCollege(collegeId, req.body);
  if (!updated) throw new NotFoundError('College not found');
  await auditRepo.logActivity({
    collegeId,
    userId: req.user.userId,
    moduleCode: MODULE_CODES.SUPER_ADMIN,
    actionType: 'UPDATE_COLLEGE',
    entityType: 'Colleges',
    entityId: collegeId,
    newValues: req.body,
  });
  return sendSuccess(res, { data: updated, message: 'College updated successfully' });
});

const toggleCollegeStatus = asyncHandler(async (req, res) => {
  const collegeId = parseInt(req.params.collegeId, 10);
  const status = req.body.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
  const updated = await collegeRepo.updateCollegeStatus(collegeId, status);
  if (!updated) throw new NotFoundError('College not found');
  await auditRepo.logActivity({
    collegeId,
    userId: req.user.userId,
    moduleCode: MODULE_CODES.SUPER_ADMIN,
    actionType: `COLLEGE_${status}`,
    entityType: 'Colleges',
    entityId: collegeId,
  });
  return sendSuccess(res, { data: updated, message: `College status changed to ${status}` });
});

const deleteCollege = asyncHandler(async (req, res) => {
  const collegeId = parseInt(req.params.collegeId, 10);
  const deleted = await collegeRepo.softDeleteCollege(collegeId);
  if (!deleted) throw new NotFoundError('College not found');
  await auditRepo.logActivity({
    collegeId,
    userId: req.user.userId,
    moduleCode: MODULE_CODES.SUPER_ADMIN,
    actionType: 'DELETE_COLLEGE',
    entityType: 'Colleges',
    entityId: collegeId,
  });
  return sendSuccess(res, { message: 'College deleted (soft delete) successfully' });
});

const listCollegeAdmins = asyncHandler(async (req, res) => {
  const collegeId = parseInt(req.params.collegeId, 10);
  const rows = await collegeService.listCollegeAdmins(collegeId);
  return sendSuccess(res, { data: rows });
});

const createCollegeAdmin = asyncHandler(async (req, res) => {
  const collegeId = parseInt(req.params.collegeId, 10);
  const user = await collegeService.createCollegeAdmin(collegeId, req.body, req.user);
  return sendCreated(
    res,
    user,
    req.body.replaceUserId
      ? 'College Admin replaced successfully'
      : 'College Admin created successfully'
  );
});

const updateCollegeAdmin = asyncHandler(async (req, res) => {
  const collegeId = parseInt(req.params.collegeId, 10);
  const userId = parseInt(req.params.userId, 10);
  const updated = await collegeService.updateCollegeAdmin(collegeId, userId, req.body, req.user);
  return sendSuccess(res, { data: updated, message: 'College Admin updated successfully' });
});

const updateCollegeAdminStatus = asyncHandler(async (req, res) => {
  const collegeId = parseInt(req.params.collegeId, 10);
  const userId = parseInt(req.params.userId, 10);
  const updated = await collegeService.updateCollegeAdminStatus(collegeId, userId, req.body, req.user);
  return sendSuccess(res, {
    data: updated,
    message: `College Admin ${req.body.isActive ? 'activated' : 'deactivated'} successfully`,
  });
});

const resetCollegeAdminPassword = asyncHandler(async (req, res) => {
  const collegeId = parseInt(req.params.collegeId, 10);
  const userId = parseInt(req.params.userId, 10);
  const data = await collegeService.resetCollegeAdminPassword(collegeId, userId, req.body.newPassword, req.user);
  return sendSuccess(res, { data, message: 'College Admin password reset successfully' });
});

const getCollegeModules = asyncHandler(async (req, res) => {
  const collegeId = parseInt(req.params.collegeId, 10);
  const modules = await rbacRepo.getEnabledModulesForCollege(collegeId);
  return sendSuccess(res, { data: modules });
});

const updateCollegeModules = asyncHandler(async (req, res) => {
  const collegeId = parseInt(req.params.collegeId, 10);
  const modules = await collegeService.toggleCollegeModules(collegeId, req.body.modules, req.user);
  return sendSuccess(res, { data: modules, message: 'College module settings updated' });
});

const getGlobalUserFilterOptions = asyncHandler(async (req, res) => {
  const options = await globalUserService.getFilterOptions(req.query.collegeId || null);
  return sendSuccess(res, { data: options });
});

const listGlobalUsers = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await globalUserService.listUsers(req.query, { offset, limit });
  return sendPaginated(res, { rows, total, page, limit });
});

const getGlobalUserById = asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const detail = await globalUserService.getUserDetail(userId);
  return sendSuccess(res, { data: detail });
});

const createGlobalUser = asyncHandler(async (req, res) => {
  const created = await globalUserService.createUser(req.body, req.user);
  return sendCreated(res, created, 'User account created successfully');
});

const updateGlobalUser = asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const updated = await globalUserService.updateUser(userId, req.body, req.user);
  return sendSuccess(res, { data: updated, message: 'User account updated successfully' });
});

const updateGlobalUserStatus = asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const updated = await globalUserService.updateUserStatus(userId, req.body, req.user);
  return sendSuccess(res, { data: updated, message: 'User status updated successfully' });
});

const resetUserPassword = asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const data = await globalUserService.resetUserPassword(userId, req.body.newPassword, req.user);
  return sendSuccess(res, { message: 'Password reset successfully', data });
});

const listUserSessions = asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const sessions = await globalUserService.listUserSessions(userId);
  return sendSuccess(res, { data: sessions });
});

const revokeUserSession = asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const result = await globalUserService.revokeUserSession(userId, req.params.sessionId, req.user);
  return sendSuccess(res, { data: result, message: 'Session revoked successfully' });
});

const revokeAllUserSessions = asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const result = await globalUserService.revokeAllUserSessions(userId, req.user);
  return sendSuccess(res, { data: result, message: `${result.revokedCount} active session(s) revoked` });
});

const getUserLoginHistory = asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await globalUserService.getUserLoginHistory(userId, { offset, limit });
  return sendPaginated(res, { rows, total, page, limit });
});

const bindCollegeTenantForSuperAdmin = asyncHandler(async (req, _res, next) => {
  const collegeId = parseInt(req.params.collegeId, 10);
  const college = await collegeRepo.findCollegeById(collegeId);
  if (!college) throw new NotFoundError('College not found');
  req.tenant = { collegeId, isSuperAdmin: true };
  return next();
});

const listEmailLogs = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await emailRepo.listEmailLogs({
    collegeId: req.query.collegeId ? parseInt(req.query.collegeId, 10) : null,
    status: req.query.status || null,
    templateCode: req.query.templateCode || null,
    search: req.query.search || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const listActivityLogs = asyncHandler(async (req, res) => {
  const format = String(req.query.format || 'json').toLowerCase();
  const filterArgs = {
    collegeId: req.query.collegeId ? parseInt(req.query.collegeId, 10) : null,
    moduleCode: req.query.moduleCode || null,
    actionType: req.query.actionType || null,
    entityType: req.query.entityType || null,
    fromDate: req.query.fromDate || null,
    toDate: req.query.toDate || null,
    search: req.query.search || null,
  };

  if (format === 'excel' || format === 'pdf') {
    const { rows } = await auditRepo.listActivityLogs({ ...filterArgs, offset: 0, limit: 5000 });
    const columns = [
      { header: 'Log ID', key: 'LogId' },
      { header: 'College', key: 'CollegeCode' },
      { header: 'Module', key: 'ModuleCode' },
      { header: 'Action', key: 'ActionType' },
      { header: 'Entity', key: 'EntityType' },
      { header: 'Entity ID', key: 'EntityId' },
      { header: 'User', key: 'Username' },
      { header: 'IP', key: 'IpAddress' },
      { header: 'Timestamp', key: 'CreatedAt' },
    ];
    if (format === 'excel') {
      const buffer = await generateExcelBuffer({ sheetName: 'Activity Logs', columns, rows });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="platform-activity-logs.xlsx"');
      return res.send(buffer);
    }
    const pdf = await generateTableReportPdf({ title: 'Platform Activity Audit Logs', collegeName: 'Multi-College ERP Platform', columns, rows });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="platform-activity-logs.pdf"');
    return res.send(pdf);
  }

  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await auditRepo.listActivityLogs({ ...filterArgs, offset, limit });
  return sendPaginated(res, { rows, total, page, limit });
});

const listLoginHistory = asyncHandler(async (req, res) => {
  const format = String(req.query.format || 'json').toLowerCase();
  const filterArgs = {
    collegeId: req.query.collegeId ? parseInt(req.query.collegeId, 10) : null,
    status: req.query.status || null,
    fromDate: req.query.fromDate || null,
    toDate: req.query.toDate || null,
    search: req.query.search || null,
  };

  if (format === 'excel' || format === 'pdf') {
    const { rows } = await auditRepo.listLoginHistory({ ...filterArgs, offset: 0, limit: 5000 });
    const columns = [
      { header: 'Username', key: 'UsernameAttempted' },
      { header: 'College Code', key: 'CollegeCodeAttempted' },
      { header: 'Status', key: 'Status' },
      { header: 'Failure Reason', key: 'FailureReason' },
      { header: 'IP', key: 'IpAddress' },
      { header: 'Timestamp', key: 'CreatedAt' },
    ];
    if (format === 'excel') {
      const buffer = await generateExcelBuffer({ sheetName: 'Login History', columns, rows });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="platform-login-history.xlsx"');
      return res.send(buffer);
    }
    const pdf = await generateTableReportPdf({ title: 'Platform Login History', collegeName: 'Multi-College ERP Platform', columns, rows });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="platform-login-history.pdf"');
    return res.send(pdf);
  }

  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await auditRepo.listLoginHistory({ ...filterArgs, offset, limit });
  return sendPaginated(res, { rows, total, page, limit });
});

const listBackups = asyncHandler(async (req, res) => {
  const rows = await collegeRepo.listBackups(req.query.collegeId ? parseInt(req.query.collegeId, 10) : null);
  return sendSuccess(res, { data: rows });
});

const triggerBackup = asyncHandler(async (req, res) => {
  const collegeId = req.body.collegeId ? parseInt(req.body.collegeId, 10) : null;
  const backup = await collegeService.triggerCollegeJsonBackup(collegeId, req.user);
  return sendCreated(res, backup, 'Backup snapshot created successfully');
});

const getCollegeWiseReports = asyncHandler(async (_req, res) => {
  const rows = await collegeRepo.getCollegeWiseReport();
  return sendSuccess(res, { data: rows });
});

module.exports = {
  getDashboardOverview,
  listColleges,
  getCollegeById,
  createCollege,
  updateCollege,
  toggleCollegeStatus,
  deleteCollege,
  listCollegeAdmins,
  createCollegeAdmin,
  updateCollegeAdmin,
  updateCollegeAdminStatus,
  resetCollegeAdminPassword,
  getCollegeModules,
  updateCollegeModules,
  getGlobalUserFilterOptions,
  listGlobalUsers,
  getGlobalUserById,
  createGlobalUser,
  updateGlobalUser,
  updateGlobalUserStatus,
  resetUserPassword,
  listUserSessions,
  revokeUserSession,
  revokeAllUserSessions,
  getUserLoginHistory,
  bindCollegeTenantForSuperAdmin,
  listActivityLogs,
  listLoginHistory,
  listBackups,
  triggerBackup,
  getCollegeWiseReports,
  listEmailLogs,
};
