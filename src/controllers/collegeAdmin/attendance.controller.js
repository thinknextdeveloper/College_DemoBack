const asyncHandler = require('../../utils/asyncHandler');
const attendanceRepo = require('../../repositories/attendance.repository');
const { parsePagination } = require('../../utils/pagination.util');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError } = require('../../utils/appError');

const listAttendance = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await attendanceRepo.listAttendance(req.tenant.collegeId, {
    attendanceType: req.query.attendanceType || null,
    classId: req.query.classId ? parseInt(req.query.classId, 10) : null,
    sectionId: req.query.sectionId ? parseInt(req.query.sectionId, 10) : null,
    subjectId: req.query.subjectId ? parseInt(req.query.subjectId, 10) : null,
    studentId: req.query.studentId ? parseInt(req.query.studentId, 10) : null,
    staffId: req.query.staffId ? parseInt(req.query.staffId, 10) : null,
    fromDate: req.query.fromDate || null,
    toDate: req.query.toDate || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const markStudentAttendance = asyncHandler(async (req, res) => {
  await attendanceRepo.markBulkStudentAttendance(req.tenant.collegeId, req.body, req.user.userId);
  return sendSuccess(res, { message: 'Student attendance saved' });
});

const markStaffAttendance = asyncHandler(async (req, res) => {
  await attendanceRepo.markStaffAttendance(req.tenant.collegeId, req.body, req.user.userId);
  return sendSuccess(res, { message: 'Staff attendance saved' });
});

const getSummary = asyncHandler(async (req, res) => {
  const rows = await attendanceRepo.getStudentSummary(req.tenant.collegeId, {
    classId: req.query.classId ? parseInt(req.query.classId, 10) : null,
    studentId: req.query.studentId ? parseInt(req.query.studentId, 10) : null,
    fromDate: req.query.fromDate || null,
    toDate: req.query.toDate || null,
  });
  return sendSuccess(res, { data: rows });
});

const sendLowAlerts = asyncHandler(async (req, res) => {
  const threshold = Number(req.body.threshold || 75);
  const alerted = await attendanceRepo.sendLowAttendanceAlerts(req.tenant.collegeId, threshold);
  return sendSuccess(res, { data: alerted, message: `Sent alerts to ${alerted.length} low-attendance students` });
});

const listCorrections = asyncHandler(async (req, res) => {
  const rows = await attendanceRepo.listCorrections(req.tenant.collegeId);
  return sendSuccess(res, { data: rows });
});

const requestCorrection = asyncHandler(async (req, res) => {
  const created = await attendanceRepo.createCorrectionRequest(req.tenant.collegeId, req.body, req.user.userId);
  return sendCreated(res, created, 'Attendance correction request submitted');
});

const decideCorrection = asyncHandler(async (req, res) => {
  const decision = req.body.approvalStatus === 'REJECTED' ? 'REJECTED' : 'APPROVED';
  const updated = await attendanceRepo.decideCorrection(req.tenant.collegeId, parseInt(req.params.id, 10), decision, req.user.userId);
  if (!updated) throw new NotFoundError('Correction request not found');
  return sendSuccess(res, { data: updated, message: `Correction ${decision.toLowerCase()}` });
});

module.exports = {
  listAttendance,
  markStudentAttendance,
  markStaffAttendance,
  getSummary,
  sendLowAlerts,
  listCorrections,
  requestCorrection,
  decideCorrection,
};
