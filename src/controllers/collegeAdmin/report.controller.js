const asyncHandler = require('../../utils/asyncHandler');
const { sql, executeQuery } = require('../../database/queryExecutor');
const collegeRepo = require('../../repositories/college.repository');
const auditRepo = require('../../repositories/audit.repository');
const { generateExcelBuffer } = require('../../utils/excel.util');
const { generateTableReportPdf } = require('../../utils/pdf.util');
const { parsePagination } = require('../../utils/pagination.util');
const { sendSuccess } = require('../../utils/apiResponse');
const { BadRequestError, ForbiddenError } = require('../../utils/appError');
const { MODULE_CODES } = require('../../config/constants');

function parseOptionalInt(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  if (!Number.isInteger(n) || n <= 0) {
    throw new BadRequestError(`Invalid numeric filter value: "${val}"`);
  }
  return n;
}

function parseOptionalDate(val, label) {
  if (val === undefined || val === null || val === '') return null;
  const s = String(val).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw new BadRequestError(`Invalid ${label} format. Use YYYY-MM-DD.`);
  }
  return s;
}

function buildFilters(req, { allowCollegeFilter = false } = {}) {
  const fromDate = parseOptionalDate(req.query.fromDate, 'fromDate');
  const toDate = parseOptionalDate(req.query.toDate, 'toDate');
  if (fromDate && toDate && fromDate > toDate) {
    throw new BadRequestError('fromDate cannot be after toDate');
  }
  return {
    collegeId: allowCollegeFilter ? parseOptionalInt(req.query.collegeId) : req.tenant.collegeId,
    departmentId: parseOptionalInt(req.query.departmentId),
    courseId: parseOptionalInt(req.query.courseId),
    classId: parseOptionalInt(req.query.classId),
    sessionId: parseOptionalInt(req.query.sessionId),
    semesterId: parseOptionalInt(req.query.semesterId),
    batchId: parseOptionalInt(req.query.batchId),
    fromDate,
    toDate,
    search: req.query.search ? String(req.query.search).trim() || null : null,
  };
}

function toSqlParams(f) {
  return [
    { name: 'CollegeId', type: sql.Int, value: f.collegeId },
    { name: 'DepartmentId', type: sql.Int, value: f.departmentId },
    { name: 'CourseId', type: sql.Int, value: f.courseId },
    { name: 'ClassId', type: sql.Int, value: f.classId },
    { name: 'SessionId', type: sql.Int, value: f.sessionId },
    { name: 'SemesterId', type: sql.Int, value: f.semesterId },
    { name: 'BatchId', type: sql.Int, value: f.batchId },
    { name: 'FromDate', type: sql.Date, value: f.fromDate },
    { name: 'ToDate', type: sql.Date, value: f.toDate },
    { name: 'Search', type: sql.NVarChar(100), value: f.search },
  ];
}

const REPORT_DEFINITIONS = {
  enquiries: {
    title: 'Enquiry Report',
    sql: `SELECT col.CollegeCode, e.EnquiryNo, e.StudentName, e.MobileNumber, e.Email, c.CourseName, ses.SessionName, e.EnquirySource, e.Status, CONVERT(VARCHAR(10), e.FollowUpDate, 23) AS FollowUpDate, CONVERT(VARCHAR(10), e.CreatedAt, 23) AS CreatedDate
          FROM dbo.Enquiries e
          INNER JOIN dbo.Colleges col ON col.CollegeId = e.CollegeId
          LEFT JOIN dbo.Courses c ON c.CourseId = e.CourseId
          LEFT JOIN dbo.AcademicSessions ses ON ses.SessionId = e.SessionId
          WHERE (@CollegeId IS NULL OR e.CollegeId = @CollegeId) AND e.IsDeleted = 0
            AND (@DepartmentId IS NULL OR c.DepartmentId = @DepartmentId)
            AND (@CourseId IS NULL OR e.CourseId = @CourseId)
            AND (@SessionId IS NULL OR e.SessionId = @SessionId)
            AND (@FromDate IS NULL OR CAST(e.CreatedAt AS DATE) >= @FromDate)
            AND (@ToDate IS NULL OR CAST(e.CreatedAt AS DATE) <= @ToDate)
            AND (@Search IS NULL OR e.StudentName LIKE N'%' + @Search + N'%' OR e.EnquiryNo LIKE N'%' + @Search + N'%' OR e.MobileNumber LIKE N'%' + @Search + N'%')`,
    orderBy: 'e.CreatedAt DESC',
    columns: [
      { header: 'College', key: 'CollegeCode' },
      { header: 'Enquiry No', key: 'EnquiryNo' },
      { header: 'Student Name', key: 'StudentName' },
      { header: 'Mobile', key: 'MobileNumber' },
      { header: 'Course', key: 'CourseName' },
      { header: 'Session', key: 'SessionName' },
      { header: 'Source', key: 'EnquirySource' },
      { header: 'Status', key: 'Status' },
      { header: 'Follow-Up', key: 'FollowUpDate' },
    ],
  },
  registrations: {
    title: 'Registration Report',
    sql: `SELECT col.CollegeCode, r.RegistrationNo, r.StudentName, r.MobileNumber, c.CourseName, ses.SessionName, r.ApprovalStatus, CONVERT(VARCHAR(10), r.CreatedAt, 23) AS CreatedDate
          FROM dbo.Registrations r
          INNER JOIN dbo.Colleges col ON col.CollegeId = r.CollegeId
          INNER JOIN dbo.Courses c ON c.CourseId = r.CourseId
          LEFT JOIN dbo.AcademicSessions ses ON ses.SessionId = r.SessionId
          WHERE (@CollegeId IS NULL OR r.CollegeId = @CollegeId) AND r.IsDeleted = 0
            AND (@DepartmentId IS NULL OR c.DepartmentId = @DepartmentId)
            AND (@CourseId IS NULL OR r.CourseId = @CourseId)
            AND (@SessionId IS NULL OR r.SessionId = @SessionId)
            AND (@FromDate IS NULL OR CAST(r.CreatedAt AS DATE) >= @FromDate)
            AND (@ToDate IS NULL OR CAST(r.CreatedAt AS DATE) <= @ToDate)
            AND (@Search IS NULL OR r.StudentName LIKE N'%' + @Search + N'%' OR r.RegistrationNo LIKE N'%' + @Search + N'%')`,
    orderBy: 'r.CreatedAt DESC',
    columns: [
      { header: 'College', key: 'CollegeCode' },
      { header: 'Reg No', key: 'RegistrationNo' },
      { header: 'Student Name', key: 'StudentName' },
      { header: 'Mobile', key: 'MobileNumber' },
      { header: 'Course', key: 'CourseName' },
      { header: 'Session', key: 'SessionName' },
      { header: 'Status', key: 'ApprovalStatus' },
      { header: 'Date', key: 'CreatedDate' },
    ],
  },
  admissions: {
    title: 'Admission Report',
    sql: `SELECT col.CollegeCode, a.AdmissionNo, a.RollNo, a.StudentName, d.DepartmentName, c.CourseName, cl.ClassName, sem.SemesterName, ses.SessionName, a.DocumentVerificationStatus, a.ApprovalStatus, CONVERT(VARCHAR(10), a.AdmissionDate, 23) AS AdmissionDate
          FROM dbo.Admissions a
          INNER JOIN dbo.Colleges col ON col.CollegeId = a.CollegeId
          INNER JOIN dbo.Courses c ON c.CourseId = a.CourseId
          LEFT JOIN dbo.Departments d ON d.DepartmentId = a.DepartmentId
          LEFT JOIN dbo.Classes cl ON cl.ClassId = a.ClassId
          LEFT JOIN dbo.Semesters sem ON sem.SemesterId = a.SemesterId
          LEFT JOIN dbo.AcademicSessions ses ON ses.SessionId = a.SessionId
          WHERE (@CollegeId IS NULL OR a.CollegeId = @CollegeId) AND a.IsDeleted = 0
            AND (@DepartmentId IS NULL OR a.DepartmentId = @DepartmentId)
            AND (@CourseId IS NULL OR a.CourseId = @CourseId)
            AND (@ClassId IS NULL OR a.ClassId = @ClassId)
            AND (@SessionId IS NULL OR a.SessionId = @SessionId)
            AND (@SemesterId IS NULL OR a.SemesterId = @SemesterId)
            AND (@BatchId IS NULL OR a.BatchId = @BatchId)
            AND (@FromDate IS NULL OR a.AdmissionDate >= @FromDate)
            AND (@ToDate IS NULL OR a.AdmissionDate <= @ToDate)
            AND (@Search IS NULL OR a.StudentName LIKE N'%' + @Search + N'%' OR a.AdmissionNo LIKE N'%' + @Search + N'%' OR a.RollNo LIKE N'%' + @Search + N'%')`,
    orderBy: 'a.CreatedAt DESC',
    columns: [
      { header: 'College', key: 'CollegeCode' },
      { header: 'Admission No', key: 'AdmissionNo' },
      { header: 'Roll No', key: 'RollNo' },
      { header: 'Student Name', key: 'StudentName' },
      { header: 'Department', key: 'DepartmentName' },
      { header: 'Course', key: 'CourseName' },
      { header: 'Class', key: 'ClassName' },
      { header: 'Session', key: 'SessionName' },
      { header: 'Docs', key: 'DocumentVerificationStatus' },
      { header: 'Status', key: 'ApprovalStatus' },
    ],
  },
  students: {
    title: 'Student Directory Report',
    sql: `SELECT col.CollegeCode, s.AdmissionNo, s.RollNo, s.StudentName, s.MobileNumber, d.DepartmentName, c.CourseName, cl.ClassName, sem.SemesterName, ses.SessionName, s.Status
          FROM dbo.Students s
          INNER JOIN dbo.Colleges col ON col.CollegeId = s.CollegeId
          INNER JOIN dbo.Courses c ON c.CourseId = s.CourseId
          LEFT JOIN dbo.Departments d ON d.DepartmentId = s.DepartmentId
          LEFT JOIN dbo.Classes cl ON cl.ClassId = s.ClassId
          LEFT JOIN dbo.Semesters sem ON sem.SemesterId = s.SemesterId
          LEFT JOIN dbo.AcademicSessions ses ON ses.SessionId = s.SessionId
          WHERE (@CollegeId IS NULL OR s.CollegeId = @CollegeId) AND s.IsDeleted = 0
            AND (@DepartmentId IS NULL OR s.DepartmentId = @DepartmentId)
            AND (@CourseId IS NULL OR s.CourseId = @CourseId)
            AND (@ClassId IS NULL OR s.ClassId = @ClassId)
            AND (@SessionId IS NULL OR s.SessionId = @SessionId)
            AND (@SemesterId IS NULL OR s.SemesterId = @SemesterId)
            AND (@BatchId IS NULL OR s.BatchId = @BatchId)
            AND (@FromDate IS NULL OR CAST(s.CreatedAt AS DATE) >= @FromDate)
            AND (@ToDate IS NULL OR CAST(s.CreatedAt AS DATE) <= @ToDate)
            AND (@Search IS NULL OR s.StudentName LIKE N'%' + @Search + N'%' OR s.AdmissionNo LIKE N'%' + @Search + N'%' OR s.RollNo LIKE N'%' + @Search + N'%')`,
    orderBy: 's.StudentName ASC',
    columns: [
      { header: 'College', key: 'CollegeCode' },
      { header: 'Admission No', key: 'AdmissionNo' },
      { header: 'Roll No', key: 'RollNo' },
      { header: 'Student Name', key: 'StudentName' },
      { header: 'Mobile', key: 'MobileNumber' },
      { header: 'Department', key: 'DepartmentName' },
      { header: 'Course', key: 'CourseName' },
      { header: 'Class', key: 'ClassName' },
      { header: 'Status', key: 'Status' },
    ],
  },
  staff: {
    title: 'Staff Directory Report',
    sql: `SELECT col.CollegeCode, st.StaffCode, st.FullName, st.Designation, d.DepartmentName, st.Phone, st.Email, st.Status
          FROM dbo.Staff st
          INNER JOIN dbo.Colleges col ON col.CollegeId = st.CollegeId
          LEFT JOIN dbo.Departments d ON d.DepartmentId = st.DepartmentId
          WHERE (@CollegeId IS NULL OR st.CollegeId = @CollegeId) AND st.IsDeleted = 0
            AND (@DepartmentId IS NULL OR st.DepartmentId = @DepartmentId)
            AND (@FromDate IS NULL OR CAST(st.CreatedAt AS DATE) >= @FromDate)
            AND (@ToDate IS NULL OR CAST(st.CreatedAt AS DATE) <= @ToDate)
            AND (@Search IS NULL OR st.FullName LIKE N'%' + @Search + N'%' OR st.StaffCode LIKE N'%' + @Search + N'%' OR st.Email LIKE N'%' + @Search + N'%')`,
    orderBy: 'st.FullName ASC',
    columns: [
      { header: 'College', key: 'CollegeCode' },
      { header: 'Staff Code', key: 'StaffCode' },
      { header: 'Name', key: 'FullName' },
      { header: 'Designation', key: 'Designation' },
      { header: 'Department', key: 'DepartmentName' },
      { header: 'Phone', key: 'Phone' },
      { header: 'Status', key: 'Status' },
    ],
  },
  attendance: {
    title: 'Attendance Summary Report',
    sql: `SELECT col.CollegeCode, s.RollNo, s.StudentName, d.DepartmentName, cl.ClassName,
                 COUNT(a.AttendanceId) AS TotalClasses,
                 SUM(CASE WHEN a.Status = N'PRESENT' THEN 1 ELSE 0 END) AS PresentCount,
                 SUM(CASE WHEN a.Status = N'ABSENT' THEN 1 ELSE 0 END) AS AbsentCount,
                 SUM(CASE WHEN a.Status = N'LEAVE' THEN 1 ELSE 0 END) AS LeaveCount,
                 CASE WHEN COUNT(a.AttendanceId) = 0 THEN 0 ELSE CAST(ROUND(100.0 * SUM(CASE WHEN a.Status = N'PRESENT' THEN 1 ELSE 0 END) / COUNT(a.AttendanceId), 2) AS DECIMAL(5,2)) END AS AttendancePct
          FROM dbo.Students s
          INNER JOIN dbo.Colleges col ON col.CollegeId = s.CollegeId
          LEFT JOIN dbo.Departments d ON d.DepartmentId = s.DepartmentId
          LEFT JOIN dbo.Classes cl ON cl.ClassId = s.ClassId
          LEFT JOIN dbo.Attendance a ON a.StudentId = s.StudentId AND a.IsDeleted = 0
            AND (@FromDate IS NULL OR a.AttendanceDate >= @FromDate)
            AND (@ToDate IS NULL OR a.AttendanceDate <= @ToDate)
          WHERE (@CollegeId IS NULL OR s.CollegeId = @CollegeId) AND s.IsDeleted = 0
            AND (@DepartmentId IS NULL OR s.DepartmentId = @DepartmentId)
            AND (@CourseId IS NULL OR s.CourseId = @CourseId)
            AND (@ClassId IS NULL OR s.ClassId = @ClassId)
            AND (@SessionId IS NULL OR s.SessionId = @SessionId)
            AND (@SemesterId IS NULL OR s.SemesterId = @SemesterId)
            AND (@BatchId IS NULL OR s.BatchId = @BatchId)
            AND (@Search IS NULL OR s.StudentName LIKE N'%' + @Search + N'%' OR s.RollNo LIKE N'%' + @Search + N'%')
          GROUP BY col.CollegeCode, s.RollNo, s.StudentName, d.DepartmentName, cl.ClassName`,
    orderBy: 's.RollNo ASC, s.StudentName ASC',
    columns: [
      { header: 'College', key: 'CollegeCode' },
      { header: 'Roll No', key: 'RollNo' },
      { header: 'Student Name', key: 'StudentName' },
      { header: 'Department', key: 'DepartmentName' },
      { header: 'Class', key: 'ClassName' },
      { header: 'Total', key: 'TotalClasses' },
      { header: 'Present', key: 'PresentCount' },
      { header: 'Absent', key: 'AbsentCount' },
      { header: 'Leave', key: 'LeaveCount' },
      { header: '%', key: 'AttendancePct' },
    ],
  },
  subjects: {
    title: 'Academic Subjects & Credits Report',
    sql: `SELECT col.CollegeCode, sub.SubjectCode, sub.SubjectName, d.DepartmentName, cl.ClassName, sem.SemesterName, sub.SubjectType, sub.Credits, sub.MaxMarks, sub.PassingMarks
          FROM dbo.Subjects sub
          INNER JOIN dbo.Colleges col ON col.CollegeId = sub.CollegeId
          LEFT JOIN dbo.Departments d ON d.DepartmentId = sub.DepartmentId
          LEFT JOIN dbo.Classes cl ON cl.ClassId = sub.ClassId
          LEFT JOIN dbo.Semesters sem ON sem.SemesterId = sub.SemesterId
          WHERE (@CollegeId IS NULL OR sub.CollegeId = @CollegeId) AND sub.IsDeleted = 0
            AND (@DepartmentId IS NULL OR sub.DepartmentId = @DepartmentId)
            AND (@CourseId IS NULL OR sub.CourseId = @CourseId)
            AND (@ClassId IS NULL OR sub.ClassId = @ClassId)
            AND (@SemesterId IS NULL OR sub.SemesterId = @SemesterId)
            AND (@Search IS NULL OR sub.SubjectName LIKE N'%' + @Search + N'%' OR sub.SubjectCode LIKE N'%' + @Search + N'%')`,
    orderBy: 'sub.SubjectCode ASC',
    columns: [
      { header: 'College', key: 'CollegeCode' },
      { header: 'Code', key: 'SubjectCode' },
      { header: 'Subject Name', key: 'SubjectName' },
      { header: 'Department', key: 'DepartmentName' },
      { header: 'Class', key: 'ClassName' },
      { header: 'Semester', key: 'SemesterName' },
      { header: 'Type', key: 'SubjectType' },
      { header: 'Credits', key: 'Credits' },
      { header: 'Max Marks', key: 'MaxMarks' },
    ],
  },
  assignments: {
    title: 'Assignments Overview Report',
    sql: `SELECT col.CollegeCode, a.Title, sub.SubjectName, cl.ClassName, sem.SemesterName, st.FullName AS TeacherName,
                 CONVERT(VARCHAR(10), a.DueDate, 23) AS DueDate, a.MaxMarks,
                 (SELECT COUNT(*) FROM dbo.AssignmentSubmissions sb WHERE sb.AssignmentId = a.AssignmentId) AS SubmissionsCount,
                 (SELECT COUNT(*) FROM dbo.AssignmentSubmissions sb WHERE sb.AssignmentId = a.AssignmentId AND sb.Status = N'CHECKED') AS CheckedCount
          FROM dbo.Assignments a
          INNER JOIN dbo.Colleges col ON col.CollegeId = a.CollegeId
          INNER JOIN dbo.Subjects sub ON sub.SubjectId = a.SubjectId
          INNER JOIN dbo.Classes cl ON cl.ClassId = a.ClassId
          LEFT JOIN dbo.Semesters sem ON sem.SemesterId = a.SemesterId
          LEFT JOIN dbo.Staff st ON st.StaffId = a.StaffId
          WHERE (@CollegeId IS NULL OR a.CollegeId = @CollegeId) AND a.IsDeleted = 0
            AND (@DepartmentId IS NULL OR sub.DepartmentId = @DepartmentId)
            AND (@ClassId IS NULL OR a.ClassId = @ClassId)
            AND (@SessionId IS NULL OR a.SessionId = @SessionId)
            AND (@SemesterId IS NULL OR a.SemesterId = @SemesterId)
            AND (@BatchId IS NULL OR a.BatchId = @BatchId)
            AND (@FromDate IS NULL OR CAST(a.DueDate AS DATE) >= @FromDate)
            AND (@ToDate IS NULL OR CAST(a.DueDate AS DATE) <= @ToDate)
            AND (@Search IS NULL OR a.Title LIKE N'%' + @Search + N'%' OR sub.SubjectName LIKE N'%' + @Search + N'%')`,
    orderBy: 'a.DueDate DESC',
    columns: [
      { header: 'College', key: 'CollegeCode' },
      { header: 'Title', key: 'Title' },
      { header: 'Subject', key: 'SubjectName' },
      { header: 'Class', key: 'ClassName' },
      { header: 'Teacher', key: 'TeacherName' },
      { header: 'Due Date', key: 'DueDate' },
      { header: 'Max Marks', key: 'MaxMarks' },
      { header: 'Submitted', key: 'SubmissionsCount' },
      { header: 'Checked', key: 'CheckedCount' },
    ],
  },
  exam_results: {
    title: 'Examination Results Report',
    sql: `SELECT col.CollegeCode, e.ExamName, sub.SubjectName, cl.ClassName, s.RollNo, s.StudentName,
                 e.MaxMarks, e.PassingMarks,
                 CASE WHEN em.IsAbsent = 1 THEN N'ABSENT' ELSE CAST(em.MarksObtained AS NVARCHAR(20)) END AS MarksDisplay,
                 em.Grade,
                 CASE WHEN em.IsAbsent = 0 AND em.MarksObtained >= e.PassingMarks THEN N'PASS' ELSE N'FAIL' END AS ResultStatus
          FROM dbo.ExamMarks em
          INNER JOIN dbo.Colleges col ON col.CollegeId = em.CollegeId
          INNER JOIN dbo.Examinations e ON e.ExaminationId = em.ExaminationId
          INNER JOIN dbo.Subjects sub ON sub.SubjectId = e.SubjectId
          INNER JOIN dbo.Classes cl ON cl.ClassId = e.ClassId
          INNER JOIN dbo.Students s ON s.StudentId = em.StudentId
          WHERE (@CollegeId IS NULL OR em.CollegeId = @CollegeId) AND e.IsDeleted = 0 AND s.IsDeleted = 0
            AND (@DepartmentId IS NULL OR s.DepartmentId = @DepartmentId)
            AND (@CourseId IS NULL OR s.CourseId = @CourseId)
            AND (@ClassId IS NULL OR e.ClassId = @ClassId)
            AND (@SessionId IS NULL OR e.SessionId = @SessionId)
            AND (@SemesterId IS NULL OR e.SemesterId = @SemesterId)
            AND (@FromDate IS NULL OR e.ExamDate >= @FromDate)
            AND (@ToDate IS NULL OR e.ExamDate <= @ToDate)
            AND (@Search IS NULL OR s.StudentName LIKE N'%' + @Search + N'%' OR s.RollNo LIKE N'%' + @Search + N'%' OR e.ExamName LIKE N'%' + @Search + N'%')`,
    orderBy: 'e.ExamDate DESC, s.RollNo ASC',
    columns: [
      { header: 'College', key: 'CollegeCode' },
      { header: 'Exam', key: 'ExamName' },
      { header: 'Subject', key: 'SubjectName' },
      { header: 'Class', key: 'ClassName' },
      { header: 'Roll No', key: 'RollNo' },
      { header: 'Student', key: 'StudentName' },
      { header: 'Marks', key: 'MarksDisplay' },
      { header: 'Grade', key: 'Grade' },
      { header: 'Result', key: 'ResultStatus' },
    ],
  },
  department_performance: {
    title: 'Department Performance Report',
    sql: `SELECT col.CollegeCode, d.DepartmentCode, d.DepartmentName,
                 (SELECT COUNT(*) FROM dbo.Students s WHERE s.CollegeId = d.CollegeId AND s.DepartmentId = d.DepartmentId AND s.IsDeleted = 0) AS Students,
                 (SELECT COUNT(*) FROM dbo.Staff st WHERE st.CollegeId = d.CollegeId AND st.DepartmentId = d.DepartmentId AND st.IsDeleted = 0) AS Staff,
                 (SELECT COUNT(*) FROM dbo.Subjects sub WHERE sub.CollegeId = d.CollegeId AND sub.DepartmentId = d.DepartmentId AND sub.IsDeleted = 0) AS Subjects,
                 (SELECT CASE WHEN COUNT(*) = 0 THEN 0 ELSE CAST(ROUND(100.0 * SUM(CASE WHEN a.Status = N'PRESENT' THEN 1 ELSE 0 END) / COUNT(*), 2) AS DECIMAL(5,2)) END
                  FROM dbo.Attendance a INNER JOIN dbo.Students s ON s.StudentId = a.StudentId
                  WHERE a.CollegeId = d.CollegeId AND s.DepartmentId = d.DepartmentId AND a.IsDeleted = 0 AND a.AttendanceType = N'STUDENT'
                    AND (@FromDate IS NULL OR a.AttendanceDate >= @FromDate) AND (@ToDate IS NULL OR a.AttendanceDate <= @ToDate)) AS AttendancePct,
                 (SELECT CASE WHEN COUNT(*) = 0 THEN 0 ELSE CAST(ROUND(100.0 * SUM(CASE WHEN em.IsAbsent = 0 AND em.MarksObtained >= e.PassingMarks THEN 1 ELSE 0 END) / COUNT(*), 2) AS DECIMAL(5,2)) END
                  FROM dbo.ExamMarks em INNER JOIN dbo.Examinations e ON e.ExaminationId = em.ExaminationId
                  INNER JOIN dbo.Students s ON s.StudentId = em.StudentId
                  WHERE em.CollegeId = d.CollegeId AND s.DepartmentId = d.DepartmentId) AS PassPct
          FROM dbo.Departments d
          INNER JOIN dbo.Colleges col ON col.CollegeId = d.CollegeId
          WHERE (@CollegeId IS NULL OR d.CollegeId = @CollegeId) AND d.IsDeleted = 0
            AND (@DepartmentId IS NULL OR d.DepartmentId = @DepartmentId)
            AND (@Search IS NULL OR d.DepartmentName LIKE N'%' + @Search + N'%' OR d.DepartmentCode LIKE N'%' + @Search + N'%')`,
    orderBy: 'col.CollegeCode ASC, d.DepartmentName ASC',
    columns: [
      { header: 'College', key: 'CollegeCode' },
      { header: 'Code', key: 'DepartmentCode' },
      { header: 'Department', key: 'DepartmentName' },
      { header: 'Students', key: 'Students' },
      { header: 'Staff', key: 'Staff' },
      { header: 'Subjects', key: 'Subjects' },
      { header: 'Attendance %', key: 'AttendancePct' },
      { header: 'Pass %', key: 'PassPct' },
    ],
  },
  batch_admissions: {
    title: 'Batch-Wise Admission Report',
    sql: `SELECT COALESCE(b.BatchName, a.AdmissionBatch, N'Unassigned') AS BatchName,
                 COALESCE(b.BatchCode, N'-') AS BatchCode,
                 c.CourseName, ses.SessionName,
                 COUNT(*) AS TotalAdmissions,
                 SUM(CASE WHEN a.ApprovalStatus = N'APPROVED' THEN 1 ELSE 0 END) AS ApprovedCount,
                 SUM(CASE WHEN a.ApprovalStatus = N'PENDING' THEN 1 ELSE 0 END) AS PendingCount
          FROM dbo.Admissions a
          INNER JOIN dbo.Courses c ON c.CourseId = a.CourseId
          INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = a.SessionId
          LEFT JOIN dbo.Batches b ON b.BatchId = a.BatchId
          WHERE (@CollegeId IS NULL OR a.CollegeId = @CollegeId) AND a.IsDeleted = 0
            AND (@BatchId IS NULL OR a.BatchId = @BatchId)
            AND (@SessionId IS NULL OR a.SessionId = @SessionId)
            AND (@CourseId IS NULL OR a.CourseId = @CourseId)
            AND (@DepartmentId IS NULL OR a.DepartmentId = @DepartmentId)
            AND (@FromDate IS NULL OR a.AdmissionDate >= @FromDate)
            AND (@ToDate IS NULL OR a.AdmissionDate <= @ToDate)
          GROUP BY COALESCE(b.BatchName, a.AdmissionBatch, N'Unassigned'), COALESCE(b.BatchCode, N'-'), c.CourseName, ses.SessionName`,
    orderBy: 'ses.SessionName DESC, BatchName ASC',
    columns: [
      { header: 'Batch Name', key: 'BatchName' },
      { header: 'Batch Code', key: 'BatchCode' },
      { header: 'Course', key: 'CourseName' },
      { header: 'Session', key: 'SessionName' },
      { header: 'Total Admissions', key: 'TotalAdmissions' },
      { header: 'Approved', key: 'ApprovedCount' },
      { header: 'Pending', key: 'PendingCount' },
    ],
  },
  batch_students: {
    title: 'Batch-Wise Student Directory Report',
    sql: `SELECT COALESCE(b.BatchName, s.AdmissionBatch, N'Unassigned') AS BatchName,
                 s.AdmissionNo, s.RollNo, s.StudentName, c.CourseName, cl.ClassName, sem.SemesterName, sec.SectionName, s.Status
          FROM dbo.Students s
          INNER JOIN dbo.Courses c ON c.CourseId = s.CourseId
          LEFT JOIN dbo.Batches b ON b.BatchId = s.BatchId
          LEFT JOIN dbo.Classes cl ON cl.ClassId = s.ClassId
          LEFT JOIN dbo.Semesters sem ON sem.SemesterId = s.SemesterId
          LEFT JOIN dbo.Sections sec ON sec.SectionId = s.SectionId
          WHERE (@CollegeId IS NULL OR s.CollegeId = @CollegeId) AND s.IsDeleted = 0
            AND (@BatchId IS NULL OR s.BatchId = @BatchId)
            AND (@SessionId IS NULL OR s.SessionId = @SessionId)
            AND (@CourseId IS NULL OR s.CourseId = @CourseId)
            AND (@DepartmentId IS NULL OR s.DepartmentId = @DepartmentId)
            AND (@ClassId IS NULL OR s.ClassId = @ClassId)
            AND (@SemesterId IS NULL OR s.SemesterId = @SemesterId)
            AND (@Search IS NULL OR s.StudentName LIKE N'%' + @Search + N'%' OR s.RollNo LIKE N'%' + @Search + N'%')`,
    orderBy: 'BatchName ASC, s.RollNo ASC, s.StudentName ASC',
    columns: [
      { header: 'Batch', key: 'BatchName' },
      { header: 'Admission No', key: 'AdmissionNo' },
      { header: 'Roll No', key: 'RollNo' },
      { header: 'Student Name', key: 'StudentName' },
      { header: 'Course', key: 'CourseName' },
      { header: 'Class', key: 'ClassName' },
      { header: 'Semester', key: 'SemesterName' },
      { header: 'Section', key: 'SectionName' },
      { header: 'Status', key: 'Status' },
    ],
  },
};

function assertExportPermission(req) {
  if (req.user.isSuperAdmin) return;
  if (req.user.permissions?.['REPORTS.EXPORT']?.allowed !== true) {
    throw new ForbiddenError('Missing required permission: REPORTS.EXPORT');
  }
}

async function runReport(req, res, { allowCollegeFilter = false } = {}) {
  const type = String(req.params.type || '').toLowerCase();
  const def = REPORT_DEFINITIONS[type];
  if (!def) throw new BadRequestError(`Unsupported report type: ${type}`);

  const filters = buildFilters(req, { allowCollegeFilter });
  const params = toSqlParams(filters);
  const format = String(req.query.format || 'json').toLowerCase();

  if (format === 'excel' || format === 'pdf') {
    assertExportPermission(req);
    const result = await executeQuery(`${def.sql} ORDER BY ${def.orderBy} OFFSET 0 ROWS FETCH NEXT 5000 ROWS ONLY`, params);
    const rows = result.recordset;

    await auditRepo.logActivity({
      collegeId: filters.collegeId || null,
      userId: req.user.userId,
      moduleCode: MODULE_CODES.REPORTS,
      actionType: 'EXPORT_REPORT',
      entityType: 'Reports',
      entityId: `${type}:${format}`,
      newValues: { filters, rowCount: rows.length },
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    if (format === 'excel') {
      const buffer = await generateExcelBuffer({
        sheetName: def.title.slice(0, 30),
        columns: def.columns,
        rows,
      });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${type}-report.xlsx"`);
      return res.send(buffer);
    }

    const college = filters.collegeId ? await collegeRepo.findCollegeById(filters.collegeId) : null;
    const pdf = await generateTableReportPdf({
      title: def.title,
      collegeName: college?.Name || 'Multi-College ERP Platform',
      columns: def.columns,
      rows,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${type}-report.pdf"`);
    return res.send(pdf);
  }

  const { page, limit, offset } = parsePagination(req.query);
  const safeLimit = Math.min(limit, 200);
  const directPagedSql = `${def.sql} ORDER BY ${def.orderBy} OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY`;
  const countSql = `SELECT COUNT(*) AS TotalCount FROM (${def.sql}) AS rpt`;

  const [rowsRes, countRes] = await Promise.all([
    executeQuery(directPagedSql, [
      ...params,
      { name: 'Offset', type: sql.Int, value: offset },
      { name: 'Limit', type: sql.Int, value: safeLimit },
    ]),
    executeQuery(countSql, params),
  ]);

  const rows = rowsRes.recordset;
  const total = countRes.recordset[0]?.TotalCount || 0;

  return sendSuccess(res, {
    data: {
      title: def.title,
      columns: def.columns,
      rows,
      meta: {
        page,
        limit: safeLimit,
        total,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    },
  });
}

const getReportData = asyncHandler(async (req, res) => runReport(req, res, { allowCollegeFilter: false }));
const getGlobalReportData = asyncHandler(async (req, res) => runReport(req, res, { allowCollegeFilter: true }));

module.exports = { getReportData, getGlobalReportData, REPORT_DEFINITIONS };
