const asyncHandler = require('../../utils/asyncHandler');
const { sql, executeQuery } = require('../../database/queryExecutor');
const collegeRepo = require('../../repositories/college.repository');
const { generateExcelBuffer } = require('../../utils/excel.util');
const { generateTableReportPdf } = require('../../utils/pdf.util');
const { sendSuccess } = require('../../utils/apiResponse');
const { BadRequestError } = require('../../utils/appError');

const REPORT_DEFINITIONS = {
  enquiries: {
    title: 'Enquiry Report',
    sql: `SELECT EnquiryNo, StudentName, MobileNumber, Email, EnquirySource, Status, CONVERT(VARCHAR(10), FollowUpDate, 23) AS FollowUpDate
          FROM dbo.Enquiries WHERE CollegeId = @CollegeId AND IsDeleted = 0 ORDER BY CreatedAt DESC`,
    columns: [
      { header: 'Enquiry No', key: 'EnquiryNo' },
      { header: 'Student Name', key: 'StudentName' },
      { header: 'Mobile', key: 'MobileNumber' },
      { header: 'Email', key: 'Email' },
      { header: 'Source', key: 'EnquirySource' },
      { header: 'Status', key: 'Status' },
      { header: 'Follow-Up', key: 'FollowUpDate' },
    ],
  },
  registrations: {
    title: 'Registration Report',
    sql: `SELECT r.RegistrationNo, r.StudentName, r.MobileNumber, c.CourseName, r.ApprovalStatus
          FROM dbo.Registrations r INNER JOIN dbo.Courses c ON c.CourseId = r.CourseId
          WHERE r.CollegeId = @CollegeId AND r.IsDeleted = 0 ORDER BY r.CreatedAt DESC`,
    columns: [
      { header: 'Reg No', key: 'RegistrationNo' },
      { header: 'Student Name', key: 'StudentName' },
      { header: 'Mobile', key: 'MobileNumber' },
      { header: 'Course', key: 'CourseName' },
      { header: 'Status', key: 'ApprovalStatus' },
    ],
  },
  admissions: {
    title: 'Admission Report',
    sql: `SELECT a.AdmissionNo, a.RollNo, a.StudentName, c.CourseName, a.DocumentVerificationStatus, a.ApprovalStatus
          FROM dbo.Admissions a INNER JOIN dbo.Courses c ON c.CourseId = a.CourseId
          WHERE a.CollegeId = @CollegeId AND a.IsDeleted = 0 ORDER BY a.CreatedAt DESC`,
    columns: [
      { header: 'Admission No', key: 'AdmissionNo' },
      { header: 'Roll No', key: 'RollNo' },
      { header: 'Student Name', key: 'StudentName' },
      { header: 'Course', key: 'CourseName' },
      { header: 'Docs', key: 'DocumentVerificationStatus' },
      { header: 'Status', key: 'ApprovalStatus' },
    ],
  },
  students: {
    title: 'Student Directory Report',
    sql: `SELECT s.AdmissionNo, s.RollNo, s.StudentName, s.MobileNumber, c.CourseName, cl.ClassName, s.Status
          FROM dbo.Students s INNER JOIN dbo.Courses c ON c.CourseId = s.CourseId LEFT JOIN dbo.Classes cl ON cl.ClassId = s.ClassId
          WHERE s.CollegeId = @CollegeId AND s.IsDeleted = 0 ORDER BY s.StudentName ASC`,
    columns: [
      { header: 'Admission No', key: 'AdmissionNo' },
      { header: 'Roll No', key: 'RollNo' },
      { header: 'Student Name', key: 'StudentName' },
      { header: 'Mobile', key: 'MobileNumber' },
      { header: 'Course', key: 'CourseName' },
      { header: 'Class', key: 'ClassName' },
      { header: 'Status', key: 'Status' },
    ],
  },
  staff: {
    title: 'Staff Directory Report',
    sql: `SELECT st.StaffCode, st.FullName, st.Designation, d.DepartmentName, st.Phone, st.Status
          FROM dbo.Staff st LEFT JOIN dbo.Departments d ON d.DepartmentId = st.DepartmentId
          WHERE st.CollegeId = @CollegeId AND st.IsDeleted = 0 ORDER BY st.FullName ASC`,
    columns: [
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
    sql: `SELECT s.RollNo, s.StudentName, COUNT(a.AttendanceId) AS TotalClasses,
                 SUM(CASE WHEN a.Status = N'PRESENT' THEN 1 ELSE 0 END) AS PresentCount,
                 SUM(CASE WHEN a.Status = N'ABSENT' THEN 1 ELSE 0 END) AS AbsentCount
          FROM dbo.Students s LEFT JOIN dbo.Attendance a ON a.StudentId = s.StudentId AND a.IsDeleted = 0
          WHERE s.CollegeId = @CollegeId AND s.IsDeleted = 0
          GROUP BY s.RollNo, s.StudentName ORDER BY s.RollNo ASC`,
    columns: [
      { header: 'Roll No', key: 'RollNo' },
      { header: 'Student Name', key: 'StudentName' },
      { header: 'Total', key: 'TotalClasses' },
      { header: 'Present', key: 'PresentCount' },
      { header: 'Absent', key: 'AbsentCount' },
    ],
  },
  subjects: {
    title: 'Academic Subjects & Credits Report',
    sql: `SELECT sub.SubjectCode, sub.SubjectName, d.DepartmentName, cl.ClassName, sem.SemesterName, sub.SubjectType, sub.Credits, sub.MaxMarks, sub.PassingMarks
          FROM dbo.Subjects sub
          LEFT JOIN dbo.Departments d ON d.DepartmentId = sub.DepartmentId
          LEFT JOIN dbo.Classes cl ON cl.ClassId = sub.ClassId
          LEFT JOIN dbo.Semesters sem ON sem.SemesterId = sub.SemesterId
          WHERE sub.CollegeId = @CollegeId AND sub.IsDeleted = 0 ORDER BY sub.SubjectCode ASC`,
    columns: [
      { header: 'Code', key: 'SubjectCode' },
      { header: 'Subject Name', key: 'SubjectName' },
      { header: 'Department', key: 'DepartmentName' },
      { header: 'Class', key: 'ClassName' },
      { header: 'Semester', key: 'SemesterName' },
      { header: 'Type', key: 'SubjectType' },
      { header: 'Credits', key: 'Credits' },
      { header: 'Max Marks', key: 'MaxMarks' },
      { header: 'Passing', key: 'PassingMarks' },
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
          WHERE a.CollegeId = @CollegeId AND a.IsDeleted = 0
            AND (@BatchId IS NULL OR a.BatchId = @BatchId)
            AND (@SessionId IS NULL OR a.SessionId = @SessionId)
          GROUP BY COALESCE(b.BatchName, a.AdmissionBatch, N'Unassigned'), COALESCE(b.BatchCode, N'-'), c.CourseName, ses.SessionName
          ORDER BY ses.SessionName DESC, BatchName ASC`,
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
          WHERE s.CollegeId = @CollegeId AND s.IsDeleted = 0
            AND (@BatchId IS NULL OR s.BatchId = @BatchId)
            AND (@SessionId IS NULL OR s.SessionId = @SessionId)
          ORDER BY BatchName ASC, s.RollNo ASC, s.StudentName ASC`,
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

const getReportData = asyncHandler(async (req, res) => {
  const type = String(req.params.type || '').toLowerCase();
  const def = REPORT_DEFINITIONS[type];
  if (!def) throw new BadRequestError(`Unsupported report type: ${type}`);

  const batchId = req.query.batchId ? parseInt(req.query.batchId, 10) : null;
  const sessionId = req.query.sessionId ? parseInt(req.query.sessionId, 10) : null;

  const result = await executeQuery(def.sql, [
    { name: 'CollegeId', type: sql.Int, value: req.tenant.collegeId },
    { name: 'BatchId', type: sql.Int, value: Number.isInteger(batchId) ? batchId : null },
    { name: 'SessionId', type: sql.Int, value: Number.isInteger(sessionId) ? sessionId : null },
  ]);

  const format = String(req.query.format || 'json').toLowerCase();
  if (format === 'excel') {
    const buffer = await generateExcelBuffer({
      sheetName: def.title.slice(0, 30),
      columns: def.columns,
      rows: result.recordset,
    });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${type}-report.xlsx"`);
    return res.send(buffer);
  }

  if (format === 'pdf') {
    const college = await collegeRepo.findCollegeById(req.tenant.collegeId);
    const pdf = await generateTableReportPdf({
      title: def.title,
      collegeName: college?.Name,
      columns: def.columns,
      rows: result.recordset,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${type}-report.pdf"`);
    return res.send(pdf);
  }

  return sendSuccess(res, { data: { title: def.title, columns: def.columns, rows: result.recordset } });
});

module.exports = { getReportData };
