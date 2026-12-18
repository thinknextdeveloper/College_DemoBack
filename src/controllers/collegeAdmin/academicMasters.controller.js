const asyncHandler = require('../../utils/asyncHandler');
const masterRegistryService = require('../../services/masterRegistry.service');
const auditRepo = require('../../repositories/audit.repository');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError } = require('../../utils/appError');
const { MODULE_CODES } = require('../../config/constants');

async function auditMaster(req, actionType, masterKey, entityId, newValues = null) {
  await auditRepo.logActivity({
    collegeId: req.tenant.collegeId,
    userId: req.user.userId,
    moduleCode: MODULE_CODES.ACADEMIC,
    actionType,
    entityType: `Master:${masterKey}`,
    entityId,
    newValues,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  }).catch(() => {});
}

const getCatalog = asyncHandler(async (_req, res) => {
  return sendSuccess(res, { data: masterRegistryService.getMasterCatalog() });
});

const listBatchStudents = asyncHandler(async (req, res) => {
  const data = await masterRegistryService.listBatchStudents(
    req.tenant.collegeId,
    parseInt(req.params.batchId, 10)
  );
  return sendSuccess(res, { data });
});

const listMasterRecords = asyncHandler(async (req, res) => {
  const { rows, total, page, limit } = await masterRegistryService.listRecords(
    req.tenant.collegeId,
    req.params.masterKey,
    req.query
  );
  return sendPaginated(res, { rows, total, page, limit });
});

const createMasterRecord = asyncHandler(async (req, res) => {
  const created = await masterRegistryService.createRecord(
    req.tenant.collegeId,
    req.params.masterKey,
    req.body || {}
  );
  await auditMaster(req, 'CREATE_MASTER', req.params.masterKey, null, req.body);
  return sendCreated(res, created, 'Master record created');
});

const updateMasterRecord = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const updated = await masterRegistryService.updateRecord(
    req.tenant.collegeId,
    req.params.masterKey,
    id,
    req.body || {}
  );
  if (!updated) throw new NotFoundError('Record not found');
  await auditMaster(req, 'UPDATE_MASTER', req.params.masterKey, id, req.body);
  return sendSuccess(res, { data: updated, message: 'Master record updated' });
});

const toggleMasterStatus = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const updated = await masterRegistryService.toggleStatus(
    req.tenant.collegeId,
    req.params.masterKey,
    id,
    Boolean(req.body?.isActive)
  );
  if (!updated) throw new NotFoundError('Record not found');
  await auditMaster(req, 'TOGGLE_MASTER_STATUS', req.params.masterKey, id, { isActive: Boolean(req.body?.isActive) });
  return sendSuccess(res, { data: updated, message: `Record ${req.body?.isActive ? 'activated' : 'deactivated'}` });
});

const deleteMasterRecord = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const ok = await masterRegistryService.deleteRecordSafe(
    req.tenant.collegeId,
    req.params.masterKey,
    id
  );
  if (!ok) throw new NotFoundError('Record not found');
  await auditMaster(req, 'DELETE_MASTER', req.params.masterKey, id);
  return sendSuccess(res, { message: 'Master record deleted' });
});

module.exports = {
  getCatalog,
  listBatchStudents,
  listMasterRecords,
  createMasterRecord,
  updateMasterRecord,
  toggleMasterStatus,
  deleteMasterRecord,
};
