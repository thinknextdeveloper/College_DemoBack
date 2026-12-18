const asyncHandler = require('../../utils/asyncHandler');
const admissionRepo = require('../../repositories/admission.repository');
const admissionService = require('../../services/admission.service');
const collegeRepo = require('../../repositories/college.repository');
const studentRepo = require('../../repositories/student.repository');
const { generateAdmissionLetterPdf, generateStudentIdCardPdf } = require('../../utils/pdf.util');
const { parsePagination } = require('../../utils/pagination.util');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError } = require('../../utils/appError');

const listAdmissions = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await admissionRepo.listAdmissions(req.tenant.collegeId, {
    approvalStatus: req.query.approvalStatus || null,
    courseId: req.query.courseId ? parseInt(req.query.courseId, 10) : null,
    search: req.query.search || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const getAdmission = asyncHandler(async (req, res) => {
  const adm = await admissionRepo.findById(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!adm) throw new NotFoundError('Admission not found');
  return sendSuccess(res, { data: adm });
});

const createAdmission = asyncHandler(async (req, res) => {
  const created = await admissionService.createAdmission(req.tenant.collegeId, req.body, req.user);
  return sendCreated(res, created, 'Admission application created');
});

const verifyDocuments = asyncHandler(async (req, res) => {
  const updated = await admissionRepo.updateVerification(
    req.tenant.collegeId,
    parseInt(req.params.id, 10),
    req.body.status || 'VERIFIED',
    req.body.remarks || null
  );
  if (!updated) throw new NotFoundError('Admission not found');
  return sendSuccess(res, { data: updated, message: 'Document verification status updated' });
});

const decideAdmission = asyncHandler(async (req, res) => {
  const result = await admissionService.decideAdmission(
    req.tenant.collegeId,
    parseInt(req.params.id, 10),
    req.body,
    req.user
  );
  return sendSuccess(res, {
    data: result,
    message: `Admission ${req.body.approvalStatus === 'REJECTED' ? 'rejected' : 'approved and student account created'}`,
  });
});

const downloadAdmissionLetter = asyncHandler(async (req, res) => {
  const admissionId = parseInt(req.params.id, 10);
  const admission = await admissionRepo.findById(req.tenant.collegeId, admissionId);
  if (!admission) throw new NotFoundError('Admission not found');
  const college = await collegeRepo.findCollegeById(req.tenant.collegeId);
  const student = admission.GeneratedStudentId
    ? await studentRepo.findById(req.tenant.collegeId, admission.GeneratedStudentId)
    : admission;
  const pdf = await generateAdmissionLetterPdf({ college, admission, student });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="admission-${admission.AdmissionNo}.pdf"`);
  return res.send(pdf);
});

const downloadIdCard = asyncHandler(async (req, res) => {
  const admissionId = parseInt(req.params.id, 10);
  const admission = await admissionRepo.findById(req.tenant.collegeId, admissionId);
  if (!admission || !admission.GeneratedStudentId) throw new NotFoundError('Approved student record not found');
  const [college, student] = await Promise.all([
    collegeRepo.findCollegeById(req.tenant.collegeId),
    studentRepo.findById(req.tenant.collegeId, admission.GeneratedStudentId),
  ]);
  const pdf = await generateStudentIdCardPdf({ college, student });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="id-card-${student.AdmissionNo}.pdf"`);
  return res.send(pdf);
});

const deleteAdmission = asyncHandler(async (req, res) => {
  const ok = await admissionRepo.softDelete(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Admission not found');
  return sendSuccess(res, { message: 'Admission deleted' });
});

module.exports = {
  listAdmissions,
  getAdmission,
  createAdmission,
  verifyDocuments,
  decideAdmission,
  downloadAdmissionLetter,
  downloadIdCard,
  deleteAdmission,
};
