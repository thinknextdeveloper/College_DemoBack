const asyncHandler = require('../../utils/asyncHandler');
const collegeRepo = require('../../repositories/college.repository');
const collegeService = require('../../services/college.service');
const rbacRepo = require('../../repositories/rbac.repository');
const auditRepo = require('../../repositories/audit.repository');
const emailRepo = require('../../repositories/email.repository');
const authRepo = require('../../repositories/auth.repository');
const { sendBrandedEmailAsync } = require('../../services/email.service');
const { parsePagination } = require('../../utils/pagination.util');
const { hashPassword, generateTempPassword } = require('../../utils/password.util');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError } = require('../../utils/appError');
const { MODULE_CODES } = require('../../config/constants');

const getDashboardOverview = asyncHandler(async (_req, res) => {
  const overview = await collegeRepo.getSuperAdminOverview();
  const collegeReport = await collegeRepo.getCollegeWiseReport();
  return sendSuccess(res, { data: { overview, collegesSummary: collegeReport } });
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

const createCollegeAdmin = asyncHandler(async (req, res) => {
  const collegeId = parseInt(req.params.collegeId, 10);
  const user = await collegeService.createCollegeAdmin(collegeId, req.body, req.user);
  return sendCreated(res, user, 'College Admin created successfully');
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

const listGlobalUsers = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await collegeRepo.listGlobalUsers({
    collegeId: req.query.collegeId ? parseInt(req.query.collegeId, 10) : null,
    userType: req.query.userType || null,
    search: req.query.search || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const resetUserPassword = asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const targetUser = await authRepo.findUserContextById(userId);
  if (!targetUser) throw new NotFoundError('User not found');
  const rawPass = req.body.newPassword || generateTempPassword();
  const hash = await hashPassword(rawPass);
  const ok = await collegeRepo.resetUserPassword(null, userId, hash);
  if (!ok) throw new NotFoundError('User not found');
  await auditRepo.logActivity({
    userId: req.user.userId,
    moduleCode: MODULE_CODES.SUPER_ADMIN,
    actionType: 'RESET_PASSWORD',
    entityType: 'Users',
    entityId: userId,
  });

  if (targetUser.Email) {
    sendBrandedEmailAsync({
      collegeId: targetUser.CollegeId || null,
      userId: targetUser.UserId,
      to: targetUser.Email,
      templateCode: 'PASSWORD_RESET',
      templateData: {
        username: targetUser.Username,
        fullName: targetUser.FullName,
        temporaryPassword: req.body.newPassword ? null : rawPass,
      },
    }).catch(() => {});
  }

  return sendSuccess(res, {
    message: 'Password reset successfully',
    data: { temporaryPassword: req.body.newPassword ? undefined : rawPass },
  });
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
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await auditRepo.listActivityLogs({
    collegeId: req.query.collegeId ? parseInt(req.query.collegeId, 10) : null,
    moduleCode: req.query.moduleCode || null,
    search: req.query.search || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const listLoginHistory = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await auditRepo.listLoginHistory({
    collegeId: req.query.collegeId ? parseInt(req.query.collegeId, 10) : null,
    status: req.query.status || null,
    search: req.query.search || null,
    offset,
    limit,
  });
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
  createCollegeAdmin,
  getCollegeModules,
  updateCollegeModules,
  listGlobalUsers,
  resetUserPassword,
  listActivityLogs,
  listLoginHistory,
  listBackups,
  triggerBackup,
  getCollegeWiseReports,
  listEmailLogs,
};
