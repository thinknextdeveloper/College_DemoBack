const asyncHandler = require('../../utils/asyncHandler');
const studentRepo = require('../../repositories/student.repository');
const academicRepo = require('../../repositories/academic.repository');
const attendanceRepo = require('../../repositories/attendance.repository');
const assignmentRepo = require('../../repositories/assignment.repository');
const examRepo = require('../../repositories/examination.repository');
const commRepo = require('../../repositories/communication.repository');
const collegeRepo = require('../../repositories/college.repository');
const { generateMarksheetPdf } = require('../../utils/pdf.util');
const { sendSuccess, sendCreated } = require('../../utils/apiResponse');
const { ForbiddenError, NotFoundError } = require('../../utils/appError');

function requireStudentProfile(req) {
  if (!req.user.studentId) throw new ForbiddenError('Student profile not linked to this account');
  return req.user.studentId;
}

const getDashboard = asyncHandler(async (req, res) => {
  const studentId = requireStudentProfile(req);
  const collegeId = req.tenant.collegeId;
  const student = await studentRepo.findById(collegeId, studentId);
  if (!student) throw new NotFoundError('Student profile not found');

  const [documents, attendanceSummary, timetable, subjects, assignments, marks, notices, calendar, leaves] = await Promise.all([
    studentRepo.listDocuments(collegeId, studentId),
    attendanceRepo.getStudentSummary(collegeId, { studentId }),
    student.ClassId ? academicRepo.listTimetables(collegeId, { classId: student.ClassId, sectionId: student.SectionId }) : [],
    academicRepo.listSubjects(collegeId, student.CourseId),
    assignmentRepo.listForStudent(collegeId, student),
    examRepo.listMarks(collegeId, { studentId }),
    commRepo.listNotices(collegeId, 'STUDENT'),
    academicRepo.listCalendar(collegeId),
    commRepo.listLeaves(collegeId, { userId: req.user.userId }),
  ]);

  const filteredNotices = notices.filter(
    (n) => n.TargetAudience !== 'CLASS' || !n.ClassId || n.ClassId === student.ClassId
  );

  return sendSuccess(res, {
    data: {
      profile: student,
      documents,
      attendance: attendanceSummary[0] || null,
      timetable,
      subjects,
      assignments,
      marks,
      notices: filteredNotices,
      calendar,
      myLeaves: leaves,
    },
  });
});

const listMyAssignments = asyncHandler(async (req, res) => {
  const studentId = requireStudentProfile(req);
  const collegeId = req.tenant.collegeId;
  const student = await studentRepo.findById(collegeId, studentId);
  if (!student) throw new NotFoundError('Student profile not found');
  const rows = await assignmentRepo.listForStudent(collegeId, student);
  return sendSuccess(res, { data: rows });
});

const submitAssignment = asyncHandler(async (req, res) => {
  const studentId = requireStudentProfile(req);
  const collegeId = req.tenant.collegeId;
  const student = await studentRepo.findById(collegeId, studentId);
  if (!student) throw new NotFoundError('Student profile not found');
  const result = await assignmentRepo.submitAssignment(
    collegeId,
    parseInt(req.params.assignmentId, 10),
    student,
    req.body
  );
  if (!result) throw new NotFoundError('Assignment not found');
  return sendCreated(res, result, 'Assignment submitted successfully');
});

const downloadMyMarksheet = asyncHandler(async (req, res) => {
  const studentId = requireStudentProfile(req);
  const [college, student, marks] = await Promise.all([
    collegeRepo.findCollegeById(req.tenant.collegeId),
    studentRepo.findById(req.tenant.collegeId, studentId),
    examRepo.listMarks(req.tenant.collegeId, { studentId }),
  ]);
  const pdf = await generateMarksheetPdf({ college, student, sessionName: student.SessionName, marks });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="marksheet-${student.AdmissionNo}.pdf"`);
  return res.send(pdf);
});

const applyLeave = asyncHandler(async (req, res) => {
  const studentId = requireStudentProfile(req);
  const created = await commRepo.createLeave(req.tenant.collegeId, {
    applicantType: 'STUDENT',
    userId: req.user.userId,
    studentId,
    fromDate: req.body.fromDate,
    toDate: req.body.toDate,
    reason: req.body.reason,
  });
  return sendCreated(res, created, 'Leave application submitted');
});

const requestRevaluation = asyncHandler(async (req, res) => {
  const studentId = requireStudentProfile(req);
  const created = await examRepo.createRevaluation(
    req.tenant.collegeId,
    studentId,
    req.body.examMarkId,
    req.body.reason
  );
  return sendCreated(res, created, 'Revaluation request submitted');
});

module.exports = {
  getDashboard,
  listMyAssignments,
  submitAssignment,
  downloadMyMarksheet,
  applyLeave,
  requestRevaluation,
};
