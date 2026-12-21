const asyncHandler = require('../../utils/asyncHandler');
const collegeRepo = require('../../repositories/college.repository');
const customFieldRepo = require('../../repositories/customField.repository');
const rbacRepo = require('../../repositories/rbac.repository');
const collegeService = require('../../services/college.service');
const auditRepo = require('../../repositories/audit.repository');
const { parsePagination } = require('../../utils/pagination.util');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError } = require('../../utils/appError');
const { MODULE_CODES } = require('../../config/constants');

const getSettings = asyncHandler(async (req, res) => {
  const college = await collegeRepo.findCollegeById(req.tenant.collegeId);
  if (!college) throw new NotFoundError('College not found');
  const modules = await rbacRepo.getEnabledModulesForCollege(req.tenant.collegeId);
  return sendSuccess(res, { data: { college, modules } });
});

const updateSettings = asyncHandler(async (req, res) => {
  const updated = await collegeRepo.updateCollegeSettings(req.tenant.collegeId, req.body);
  await auditRepo.logActivity({
    collegeId: req.tenant.collegeId,
    userId: req.user.userId,
    moduleCode: MODULE_CODES.SETTINGS,
    actionType: 'UPDATE_SETTINGS',
    entityType: 'CollegeSettings',
    entityId: req.tenant.collegeId,
    newValues: req.body,
  });
  return sendSuccess(res, { data: updated, message: 'College settings updated' });
});

const listCollegeUsers = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await collegeRepo.listGlobalUsers({
    collegeId: req.tenant.collegeId,
    userType: req.query.userType || null,
    search: req.query.search || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const listCustomFields = asyncHandler(async (req, res) => {
  const rows = await customFieldRepo.listFields(req.tenant.collegeId, req.query.moduleCode || null);
  return sendSuccess(res, { data: rows });
});

const createCustomField = asyncHandler(async (req, res) => {
  const field = await customFieldRepo.createField(req.tenant.collegeId, req.body);
  return sendCreated(res, field, 'Custom field created');
});

const updateCustomField = asyncHandler(async (req, res) => {
  const fieldId = parseInt(req.params.customFieldId, 10);
  const field = await customFieldRepo.updateField(req.tenant.collegeId, fieldId, req.body);
  if (!field) throw new NotFoundError('Custom field not found');
  return sendSuccess(res, { data: field, message: 'Custom field updated' });
});

const deleteCustomField = asyncHandler(async (req, res) => {
  const fieldId = parseInt(req.params.customFieldId, 10);
  const ok = await customFieldRepo.softDeleteField(req.tenant.collegeId, fieldId);
  if (!ok) throw new NotFoundError('Custom field not found');
  return sendSuccess(res, { message: 'Custom field deleted' });
});

const listCollegeAuditLogs = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await auditRepo.listActivityLogs({
    collegeId: req.tenant.collegeId,
    moduleCode: req.query.moduleCode || null,
    actionType: req.query.actionType || null,
    entityType: req.query.entityType || null,
    fromDate: req.query.fromDate || null,
    toDate: req.query.toDate || null,
    search: req.query.search || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const listCollegeLoginHistory = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await auditRepo.listLoginHistory({
    collegeId: req.tenant.collegeId,
    status: req.query.status || null,
    fromDate: req.query.fromDate || null,
    toDate: req.query.toDate || null,
    search: req.query.search || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const listCollegePermissionHistory = asyncHandler(async (req, res) => {
  const rows = await rbacRepo.listPermissionHistory(req.tenant.collegeId);
  return sendSuccess(res, { data: rows });
});

const listCollegeBackups = asyncHandler(async (req, res) => {
  const rows = await collegeRepo.listBackups(req.tenant.collegeId);
  return sendSuccess(res, { data: rows });
});

const triggerCollegeBackup = asyncHandler(async (req, res) => {
  const backup = await collegeService.triggerCollegeJsonBackup(req.tenant.collegeId, req.user);
  return sendCreated(res, backup, 'College backup exported successfully');
});

module.exports = {
  getSettings,
  updateSettings,
  listCollegeUsers,
  listCustomFields,
  createCustomField,
  updateCustomField,
  deleteCustomField,
  listCollegeAuditLogs,
  listCollegeLoginHistory,
  listCollegePermissionHistory,
  listCollegeBackups,
  triggerCollegeBackup,
};
