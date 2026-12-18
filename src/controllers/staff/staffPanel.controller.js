const asyncHandler = require('../../utils/asyncHandler');
const { sql, executeQuery } = require('../../database/queryExecutor');
const academicRepo = require('../../repositories/academic.repository');
const attendanceRepo = require('../../repositories/attendance.repository');
const assignmentRepo = require('../../repositories/assignment.repository');
const examRepo = require('../../repositories/examination.repository');
const commRepo = require('../../repositories/communication.repository');
const staffRepo = require('../../repositories/staff.repository');
const { sendSuccess, sendCreated } = require('../../utils/apiResponse');
const { ForbiddenError } = require('../../utils/appError');

function requireStaffProfile(req) {
  if (!req.user.staffId) throw new ForbiddenError('Staff profile not linked to this account');
  return req.user.staffId;
}

const getDashboard = asyncHandler(async (req, res) => {
  const staffId = requireStaffProfile(req);
  const collegeId = req.tenant.collegeId;
  const [profile, allocations, timetable, assignments, notices, leaves] = await Promise.all([
    staffRepo.findById(collegeId, staffId),
    academicRepo.listAllocations(collegeId, { staffId }),
    academicRepo.listTimetables(collegeId, { staffId }),
    assignmentRepo.listAssignments(collegeId, { staffId, offset: 0, limit: 10 }),
    commRepo.listNotices(collegeId, 'STAFF'),
    commRepo.listLeaves(collegeId, { userId: req.user.userId }),
  ]);

  return sendSuccess(res, {
    data: {
      profile,
      assignedClasses: allocations,
      timetable,
      recentAssignments: assignments.rows,
      notices,
      myLeaves: leaves,
    },
  });
});

const getMyStudents = asyncHandler(async (req, res) => {
  const staffId = requireStaffProfile(req);
  const resStudents = await executeQuery(
    `SELECT DISTINCT s.StudentId, s.AdmissionNo, s.RollNo, s.StudentName, s.MobileNumber,
            cl.ClassName, sec.SectionName, c.CourseName
     FROM dbo.Students s
     INNER JOIN dbo.StaffSubjectAllocations a
       ON a.CollegeId = s.CollegeId AND a.ClassId = s.ClassId
      AND (a.SectionId IS NULL OR a.SectionId = s.SectionId)
     INNER JOIN dbo.Classes cl ON cl.ClassId = s.ClassId
     LEFT JOIN dbo.Sections sec ON sec.SectionId = s.SectionId
     INNER JOIN dbo.Courses c ON c.CourseId = s.CourseId
     WHERE s.CollegeId = @CollegeId AND s.IsDeleted = 0 AND a.StaffId = @StaffId AND a.IsActive = 1
     ORDER BY cl.ClassName, s.RollNo;`,
    [
      { name: 'CollegeId', type: sql.Int, value: req.tenant.collegeId },
      { name: 'StaffId', type: sql.Int, value: staffId },
    ]
  );
  return sendSuccess(res, { data: resStudents.recordset });
});

const markAttendance = asyncHandler(async (req, res) => {
  requireStaffProfile(req);
  if (req.user.userType === 'STAFF' && req.body.classId) {
    const allowed = (req.user.assignedClasses || []).some((a) => a.ClassId === Number(req.body.classId));
    if (!allowed) {
      throw new ForbiddenError('You are not assigned to mark attendance for this class');
    }
  }
  await attendanceRepo.markBulkStudentAttendance(req.tenant.collegeId, req.body, req.user.userId);
  return sendSuccess(res, { message: 'Class attendance recorded' });
});

const applyLeave = asyncHandler(async (req, res) => {
  const staffId = requireStaffProfile(req);
  const created = await commRepo.createLeave(req.tenant.collegeId, {
    applicantType: 'STAFF',
    userId: req.user.userId,
    staffId,
    fromDate: req.body.fromDate,
    toDate: req.body.toDate,
    reason: req.body.reason,
  });
  return sendCreated(res, created, 'Leave application submitted');
});

module.exports = {
  getDashboard,
  getMyStudents,
  markAttendance,
  applyLeave,
};
