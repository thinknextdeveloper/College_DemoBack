const asyncHandler = require('../../utils/asyncHandler');
const { sql, executeQuery } = require('../../database/queryExecutor');
const examRepo = require('../../repositories/examination.repository');
const collegeRepo = require('../../repositories/college.repository');
const studentRepo = require('../../repositories/student.repository');
const { sendBrandedEmailAsync } = require('../../services/email.service');
const { generateMarksheetPdf } = require('../../utils/pdf.util');
const { parsePagination } = require('../../utils/pagination.util');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError } = require('../../utils/appError');

const listExams = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await examRepo.listExams(req.tenant.collegeId, {
    sessionId: req.query.sessionId ? parseInt(req.query.sessionId, 10) : null,
    classId: req.query.classId ? parseInt(req.query.classId, 10) : null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const createExam = asyncHandler(async (req, res) => {
  const created = await examRepo.createExam(req.tenant.collegeId, req.body, req.user.userId);

  executeQuery(
    `SELECT s.UserId, s.StudentName, s.Email, sub.SubjectName
     FROM dbo.Students s
     CROSS JOIN (SELECT TOP 1 SubjectName FROM dbo.Subjects WHERE SubjectId = @SubjectId AND CollegeId = @CollegeId) sub
     WHERE s.CollegeId = @CollegeId AND s.IsDeleted = 0 AND s.Status = N'ACTIVE'
       AND s.ClassId = @ClassId AND s.Email IS NOT NULL;`,
    [
      { name: 'CollegeId', type: sql.Int, value: req.tenant.collegeId },
      { name: 'ClassId', type: sql.Int, value: created.ClassId },
      { name: 'SubjectId', type: sql.Int, value: created.SubjectId },
    ]
  ).then((stuRes) => {
    for (const s of stuRes.recordset) {
      sendBrandedEmailAsync({
        collegeId: req.tenant.collegeId,
        userId: s.UserId,
        to: s.Email,
        templateCode: 'EXAM_SCHEDULE',
        templateData: {
          recipientName: s.StudentName,
          examName: created.ExamName,
          examType: created.ExamType,
          subjectName: s.SubjectName,
          examDate: String(created.ExamDate || '').slice(0, 10),
          maxMarks: created.MaxMarks,
          passingMarks: created.PassingMarks,
        },
      }).catch(() => {});
    }
  }).catch(() => {});

  return sendCreated(res, created, 'Examination created');
});

const saveMarks = asyncHandler(async (req, res) => {
  const examId = parseInt(req.params.id, 10);
  const ok = await examRepo.saveBulkMarks(req.tenant.collegeId, examId, req.body.entries || [], req.user.userId);
  if (!ok) throw new NotFoundError('Examination not found');
  return sendSuccess(res, { message: 'Marks saved and grades computed' });
});

const publishExam = asyncHandler(async (req, res) => {
  const examId = parseInt(req.params.id, 10);
  const updated = await examRepo.publishExam(req.tenant.collegeId, examId);
  if (!updated) throw new NotFoundError('Examination not found');

  executeQuery(
    `SELECT em.MarksObtained, em.Grade, em.IsAbsent, s.UserId, s.StudentName, s.Email,
            e.ExamName, e.MaxMarks, sub.SubjectName
     FROM dbo.ExamMarks em
     INNER JOIN dbo.Students s ON s.StudentId = em.StudentId
     INNER JOIN dbo.Examinations e ON e.ExaminationId = em.ExaminationId
     INNER JOIN dbo.Subjects sub ON sub.SubjectId = e.SubjectId
     WHERE em.ExaminationId = @ExaminationId AND em.CollegeId = @CollegeId AND s.Email IS NOT NULL;`,
    [
      { name: 'ExaminationId', type: sql.Int, value: examId },
      { name: 'CollegeId', type: sql.Int, value: req.tenant.collegeId },
    ]
  ).then((resMarks) => {
    for (const m of resMarks.recordset) {
      sendBrandedEmailAsync({
        collegeId: req.tenant.collegeId,
        userId: m.UserId,
        to: m.Email,
        templateCode: 'EXAM_RESULT',
        templateData: {
          studentName: m.StudentName,
          examName: m.ExamName,
          subjectName: m.SubjectName,
          marksObtained: m.MarksObtained,
          maxMarks: m.MaxMarks,
          grade: m.Grade,
          isAbsent: Boolean(m.IsAbsent),
        },
      }).catch(() => {});
    }
  }).catch(() => {});

  return sendSuccess(res, { data: updated, message: 'Results published' });
});

const listMarks = asyncHandler(async (req, res) => {
  const rows = await examRepo.listMarks(req.tenant.collegeId, {
    examinationId: req.query.examinationId ? parseInt(req.query.examinationId, 10) : null,
    studentId: req.query.studentId ? parseInt(req.query.studentId, 10) : null,
  });
  return sendSuccess(res, { data: rows });
});

const downloadMarksheetPdf = asyncHandler(async (req, res) => {
  const studentId = parseInt(req.params.studentId, 10);
  const [college, student, marks] = await Promise.all([
    collegeRepo.findCollegeById(req.tenant.collegeId),
    studentRepo.findById(req.tenant.collegeId, studentId),
    examRepo.listMarks(req.tenant.collegeId, { studentId }),
  ]);
  if (!student) throw new NotFoundError('Student not found');
  const pdf = await generateMarksheetPdf({ college, student, sessionName: student.SessionName, marks });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="marksheet-${student.AdmissionNo}.pdf"`);
  return res.send(pdf);
});

const listRevaluations = asyncHandler(async (req, res) => {
  const rows = await examRepo.listRevaluations(req.tenant.collegeId);
  return sendSuccess(res, { data: rows });
});

module.exports = {
  listExams,
  createExam,
  saveMarks,
  publishExam,
  listMarks,
  downloadMarksheetPdf,
  listRevaluations,
};
