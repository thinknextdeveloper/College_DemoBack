const asyncHandler = require('../../utils/asyncHandler');
const regRepo = require('../../repositories/registration.repository');
const regService = require('../../services/registration.service');
const { parsePagination } = require('../../utils/pagination.util');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError } = require('../../utils/appError');

const listRegistrations = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await regRepo.listRegistrations(req.tenant.collegeId, {
    approvalStatus: req.query.approvalStatus || null,
    courseId: req.query.courseId ? parseInt(req.query.courseId, 10) : null,
    search: req.query.search || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const getRegistration = asyncHandler(async (req, res) => {
  const reg = await regRepo.findById(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!reg) throw new NotFoundError('Registration not found');
  return sendSuccess(res, { data: reg });
});

const createRegistration = asyncHandler(async (req, res) => {
  const created = await regService.createRegistration(req.tenant.collegeId, req.body, req.user);
  return sendCreated(res, created, 'Registration created');
});

const approveOrReject = asyncHandler(async (req, res) => {
  const status = req.body.approvalStatus === 'REJECTED' ? 'REJECTED' : 'APPROVED';
  const updated = await regRepo.updateApproval(
    req.tenant.collegeId,
    parseInt(req.params.id, 10),
    status,
    req.body.remarks || null,
    req.user.userId
  );
  if (!updated) throw new NotFoundError('Registration not found');
  return sendSuccess(res, { data: updated, message: `Registration ${status.toLowerCase()}` });
});

const deleteRegistration = asyncHandler(async (req, res) => {
  const ok = await regRepo.softDelete(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Registration not found');
  return sendSuccess(res, { message: 'Registration deleted' });
});

module.exports = {
  listRegistrations,
  getRegistration,
  createRegistration,
  approveOrReject,
  deleteRegistration,
};
