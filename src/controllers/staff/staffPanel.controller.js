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
  const [profile, allocations, timetable, assignments, notices, leaves, attendanceRes, pendingRes, examsRes] = await Promise.all([
    staffRepo.findById(collegeId, staffId),
    academicRepo.listAllocations(collegeId, { staffId }),
    academicRepo.listTimetables(collegeId, { staffId }),
    assignmentRepo.listAssignments(collegeId, { staffId, offset: 0, limit: 10 }),
    commRepo.listNotices(collegeId, 'STAFF'),
    commRepo.listLeaves(collegeId, { userId: req.user.userId }),
    executeQuery(
      `SELECT COUNT(*) AS TotalMarked,
              SUM(CASE WHEN a.Status = N'PRESENT' THEN 1 ELSE 0 END) AS PresentCount,
              SUM(CASE WHEN a.Status = N'ABSENT' THEN 1 ELSE 0 END) AS AbsentCount,
              SUM(CASE WHEN a.Status = N'LEAVE' THEN 1 ELSE 0 END) AS LeaveCount,
              CASE WHEN COUNT(*) = 0 THEN 0
                   ELSE CAST(ROUND(100.0 * SUM(CASE WHEN a.Status = N'PRESENT' THEN 1 ELSE 0 END) / COUNT(*), 2) AS DECIMAL(5,2))
              END AS AttendancePercentage
       FROM dbo.Attendance a
       INNER JOIN dbo.StaffSubjectAllocations al
         ON al.CollegeId = a.CollegeId AND al.ClassId = a.ClassId AND al.SubjectId = a.SubjectId
        AND al.StaffId = @StaffId AND al.IsActive = 1
       WHERE a.CollegeId = @CollegeId AND a.IsDeleted = 0 AND a.AttendanceType = N'STUDENT';`,
      [
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'StaffId', type: sql.Int, value: staffId },
      ]
    ),
    executeQuery(
      `SELECT
         (SELECT COUNT(*) FROM dbo.Assignments WHERE CollegeId = @CollegeId AND StaffId = @StaffId AND IsDeleted = 0 AND DueDate >= SYSUTCDATETIME()) AS ActiveAssignments,
         (SELECT COUNT(*) FROM dbo.AssignmentSubmissions sub
          INNER JOIN dbo.Assignments a ON a.AssignmentId = sub.AssignmentId
          WHERE a.CollegeId = @CollegeId AND a.StaffId = @StaffId AND a.IsDeleted = 0 AND sub.Status = N'SUBMITTED') AS SubmissionsToGrade;`,
      [
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'StaffId', type: sql.Int, value: staffId },
      ]
    ),
    executeQuery(
      `SELECT DISTINCT TOP 10 e.ExaminationId, e.ExamName, e.ExamType, e.ExamDate, e.MaxMarks, e.PassingMarks, e.Status,
              cl.ClassName, sub.SubjectName
       FROM dbo.Examinations e
       INNER JOIN dbo.Classes cl ON cl.ClassId = e.ClassId
       INNER JOIN dbo.Subjects sub ON sub.SubjectId = e.SubjectId
       INNER JOIN dbo.StaffSubjectAllocations al
         ON al.CollegeId = e.CollegeId AND al.ClassId = e.ClassId AND al.SubjectId = e.SubjectId
        AND al.StaffId = @StaffId AND al.IsActive = 1
       WHERE e.CollegeId = @CollegeId AND e.IsDeleted = 0 AND e.ExamDate >= CAST(SYSUTCDATETIME() AS DATE)
       ORDER BY e.ExamDate ASC;`,
      [
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'StaffId', type: sql.Int, value: staffId },
      ]
    ),
  ]);

  return sendSuccess(res, {
    data: {
      profile,
      assignedClasses: allocations,
      timetable,
      recentAssignments: assignments.rows,
      notices,
      myLeaves: leaves,
      attendanceSummary: attendanceRes.recordset[0] || { TotalMarked: 0, PresentCount: 0, AbsentCount: 0, LeaveCount: 0, AttendancePercentage: 0 },
      assignmentStats: pendingRes.recordset[0] || { ActiveAssignments: 0, SubmissionsToGrade: 0 },
      upcomingExams: examsRes.recordset,
    },
  });
});

const getHodDashboard = asyncHandler(async (req, res) => {
  const collegeId = req.tenant.collegeId;
  let departmentId = req.user.departmentId || null;

  if (!departmentId && req.user.staffId) {
    const profile = await staffRepo.findById(collegeId, req.user.staffId);
    departmentId = profile?.DepartmentId || null;
  }

  if (!departmentId) {
    return sendSuccess(res, {
      data: {
        department: null,
        metrics: { TotalStudents: 0, TotalStaff: 0, TotalSubjects: 0, TotalCourses: 0, TotalClasses: 0, AttendancePercentage: 0, AverageMarksPercentage: 0, PassPercentage: 0, PendingAssignments: 0 },
        staffList: [],
        subjectsList: [],
        attendanceByClass: [],
        academicPerformance: [],
        message: 'No department is assigned to this HOD account yet.',
      },
    });
  }

  const params = [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'DepartmentId', type: sql.Int, value: departmentId },
  ];

  const [deptRes, metricsRes, staffListRes, subjectsRes, attByClassRes, perfRes] = await Promise.all([
    executeQuery(
      `SELECT TOP 1 DepartmentId, DepartmentCode, DepartmentName FROM dbo.Departments WHERE CollegeId = @CollegeId AND DepartmentId = @DepartmentId AND IsDeleted = 0`,
      params
    ),
    executeQuery(
      `SELECT
         (SELECT COUNT(*) FROM dbo.Students WHERE CollegeId = @CollegeId AND DepartmentId = @DepartmentId AND IsDeleted = 0 AND Status = N'ACTIVE') AS TotalStudents,
         (SELECT COUNT(*) FROM dbo.Staff WHERE CollegeId = @CollegeId AND DepartmentId = @DepartmentId AND IsDeleted = 0 AND Status = N'ACTIVE') AS TotalStaff,
         (SELECT COUNT(*) FROM dbo.Subjects WHERE CollegeId = @CollegeId AND DepartmentId = @DepartmentId AND IsDeleted = 0) AS TotalSubjects,
         (SELECT COUNT(*) FROM dbo.Courses WHERE CollegeId = @CollegeId AND DepartmentId = @DepartmentId AND IsDeleted = 0) AS TotalCourses,
         (SELECT COUNT(*) FROM dbo.Classes WHERE CollegeId = @CollegeId AND DepartmentId = @DepartmentId AND IsDeleted = 0) AS TotalClasses,
         (SELECT CASE WHEN COUNT(*) = 0 THEN 0 ELSE CAST(ROUND(100.0 * SUM(CASE WHEN a.Status = N'PRESENT' THEN 1 ELSE 0 END) / COUNT(*), 2) AS DECIMAL(5,2)) END
          FROM dbo.Attendance a INNER JOIN dbo.Students s ON s.StudentId = a.StudentId
          WHERE a.CollegeId = @CollegeId AND s.DepartmentId = @DepartmentId AND a.IsDeleted = 0 AND a.AttendanceType = N'STUDENT') AS AttendancePercentage,
         (SELECT CASE WHEN COUNT(*) = 0 THEN 0 ELSE CAST(ROUND(AVG(CASE WHEN e.MaxMarks > 0 THEN (em.MarksObtained * 100.0) / e.MaxMarks ELSE 0 END), 2) AS DECIMAL(5,2)) END
          FROM dbo.ExamMarks em INNER JOIN dbo.Examinations e ON e.ExaminationId = em.ExaminationId
          INNER JOIN dbo.Students s ON s.StudentId = em.StudentId
          WHERE em.CollegeId = @CollegeId AND s.DepartmentId = @DepartmentId AND em.IsAbsent = 0) AS AverageMarksPercentage,
         (SELECT CASE WHEN COUNT(*) = 0 THEN 0 ELSE CAST(ROUND(100.0 * SUM(CASE WHEN em.IsAbsent = 0 AND em.MarksObtained >= e.PassingMarks THEN 1 ELSE 0 END) / COUNT(*), 2) AS DECIMAL(5,2)) END
          FROM dbo.ExamMarks em INNER JOIN dbo.Examinations e ON e.ExaminationId = em.ExaminationId
          INNER JOIN dbo.Students s ON s.StudentId = em.StudentId
          WHERE em.CollegeId = @CollegeId AND s.DepartmentId = @DepartmentId) AS PassPercentage,
         (SELECT COUNT(*) FROM dbo.Assignments a INNER JOIN dbo.Subjects sub ON sub.SubjectId = a.SubjectId
          WHERE a.CollegeId = @CollegeId AND sub.DepartmentId = @DepartmentId AND a.IsDeleted = 0 AND a.DueDate >= SYSUTCDATETIME()) AS PendingAssignments;`,
      params
    ),
    executeQuery(
      `SELECT StaffId, StaffCode, FullName, Designation, Email, Phone, Status
       FROM dbo.Staff WHERE CollegeId = @CollegeId AND DepartmentId = @DepartmentId AND IsDeleted = 0
       ORDER BY FullName ASC`,
      params
    ),
    executeQuery(
      `SELECT sub.SubjectId, sub.SubjectCode, sub.SubjectName, sub.SubjectType, sub.Credits, cl.ClassName
       FROM dbo.Subjects sub LEFT JOIN dbo.Classes cl ON cl.ClassId = sub.ClassId
       WHERE sub.CollegeId = @CollegeId AND sub.DepartmentId = @DepartmentId AND sub.IsDeleted = 0
       ORDER BY sub.SubjectCode ASC`,
      params
    ),
    executeQuery(
      `SELECT cl.ClassId, cl.ClassName,
              COUNT(a.AttendanceId) AS TotalRecords,
              SUM(CASE WHEN a.Status = N'PRESENT' THEN 1 ELSE 0 END) AS PresentCount,
              SUM(CASE WHEN a.Status = N'ABSENT' THEN 1 ELSE 0 END) AS AbsentCount,
              CASE WHEN COUNT(a.AttendanceId) = 0 THEN 0 ELSE CAST(ROUND(100.0 * SUM(CASE WHEN a.Status = N'PRESENT' THEN 1 ELSE 0 END) / COUNT(a.AttendanceId), 2) AS DECIMAL(5,2)) END AS AttendancePercentage
       FROM dbo.Classes cl
       LEFT JOIN dbo.Attendance a ON a.ClassId = cl.ClassId AND a.CollegeId = cl.CollegeId AND a.IsDeleted = 0 AND a.AttendanceType = N'STUDENT'
       WHERE cl.CollegeId = @CollegeId AND cl.DepartmentId = @DepartmentId AND cl.IsDeleted = 0
       GROUP BY cl.ClassId, cl.ClassName
       ORDER BY cl.ClassName ASC`,
      params
    ),
    executeQuery(
      `SELECT sub.SubjectCode, sub.SubjectName,
              COUNT(em.ExamMarkId) AS EvaluatedCount,
              CAST(ROUND(AVG(CASE WHEN em.IsAbsent = 0 AND e.MaxMarks > 0 THEN (em.MarksObtained * 100.0) / e.MaxMarks ELSE NULL END), 2) AS DECIMAL(5,2)) AS AveragePercentage,
              CASE WHEN COUNT(em.ExamMarkId) = 0 THEN 0 ELSE CAST(ROUND(100.0 * SUM(CASE WHEN em.IsAbsent = 0 AND em.MarksObtained >= e.PassingMarks THEN 1 ELSE 0 END) / COUNT(em.ExamMarkId), 2) AS DECIMAL(5,2)) END AS PassPercentage
       FROM dbo.Subjects sub
       LEFT JOIN dbo.Examinations e ON e.SubjectId = sub.SubjectId AND e.CollegeId = sub.CollegeId AND e.IsDeleted = 0
       LEFT JOIN dbo.ExamMarks em ON em.ExaminationId = e.ExaminationId AND em.CollegeId = sub.CollegeId
       WHERE sub.CollegeId = @CollegeId AND sub.DepartmentId = @DepartmentId AND sub.IsDeleted = 0
       GROUP BY sub.SubjectCode, sub.SubjectName
       ORDER BY sub.SubjectCode ASC`,
      params
    ),
  ]);

  return sendSuccess(res, {
    data: {
      department: deptRes.recordset[0] || null,
      metrics: metricsRes.recordset[0] || {},
      staffList: staffListRes.recordset,
      subjectsList: subjectsRes.recordset,
      attendanceByClass: attByClassRes.recordset,
      academicPerformance: perfRes.recordset,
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
  getHodDashboard,
  getMyStudents,
  markAttendance,
  applyLeave,
};
