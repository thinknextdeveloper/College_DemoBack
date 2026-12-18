const asyncHandler = require('../../utils/asyncHandler');
const enquiryRepo = require('../../repositories/enquiry.repository');
const enquiryService = require('../../services/enquiry.service');
const customFieldRepo = require('../../repositories/customField.repository');
const { parsePagination } = require('../../utils/pagination.util');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError } = require('../../utils/appError');
const { MODULE_CODES } = require('../../config/constants');

const listEnquiries = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await enquiryRepo.listEnquiries(req.tenant.collegeId, {
    status: req.query.status || null,
    courseId: req.query.courseId ? parseInt(req.query.courseId, 10) : null,
    sessionId: req.query.sessionId ? parseInt(req.query.sessionId, 10) : null,
    search: req.query.search || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const getEnquiry = asyncHandler(async (req, res) => {
  const enquiryId = parseInt(req.params.id, 10);
  const enquiry = await enquiryRepo.findById(req.tenant.collegeId, enquiryId);
  if (!enquiry) throw new NotFoundError('Enquiry not found');
  const [followups, customFields] = await Promise.all([
    enquiryRepo.listFollowups(req.tenant.collegeId, enquiryId),
    customFieldRepo.getEntityValues(req.tenant.collegeId, MODULE_CODES.ENQUIRY, 'ENQUIRY', enquiryId),
  ]);
  return sendSuccess(res, { data: { ...enquiry, followups, customFields } });
});

const createEnquiry = asyncHandler(async (req, res) => {
  const result = await enquiryService.createEnquiry(req.tenant.collegeId, req.body, req.user);
  return sendCreated(res, result, 'Enquiry created successfully');
});

const updateEnquiry = asyncHandler(async (req, res) => {
  const enquiryId = parseInt(req.params.id, 10);
  const updated = await enquiryRepo.updateEnquiry(req.tenant.collegeId, enquiryId, req.body);
  if (!updated) throw new NotFoundError('Enquiry not found');
  if (req.body.customFields) {
    await customFieldRepo.saveEntityValues(req.tenant.collegeId, 'ENQUIRY', enquiryId, req.body.customFields);
  }
  return sendSuccess(res, { data: updated, message: 'Enquiry updated' });
});

const deleteEnquiry = asyncHandler(async (req, res) => {
  const ok = await enquiryRepo.softDelete(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Enquiry not found');
  return sendSuccess(res, { message: 'Enquiry deleted' });
});

const addFollowup = asyncHandler(async (req, res) => {
  const followup = await enquiryService.addFollowup(req.tenant.collegeId, parseInt(req.params.id, 10), req.body, req.user);
  return sendCreated(res, followup, 'Follow-up recorded');
});

module.exports = {
  listEnquiries,
  getEnquiry,
  createEnquiry,
  updateEnquiry,
  deleteEnquiry,
  addFollowup,
};
