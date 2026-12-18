const { sql, executeQuery } = require('../database/queryExecutor');
const { withTransaction } = require('../database/transaction');
const EXAMINATION_SQL = require('../sql/examination.sql');
const { assertIdsInCollege, assertAcademicHierarchy } = require('../utils/tenantGuard.util');

async function computeGrade(collegeId, marks, maxMarks, isAbsent, txReq = null) {
  if (isAbsent) return 'AB';
  const pct = maxMarks > 0 ? (Number(marks || 0) / Number(maxMarks)) * 100 : 0;
  const gsRes = await executeQuery(
    `SELECT TOP 1 GradeCode
     FROM dbo.GradingSystems
     WHERE CollegeId = @CollegeId AND IsDeleted = 0 AND IsActive = 1
       AND @Pct >= MinPct AND @Pct <= MaxPct
     ORDER BY MaxPct DESC;`,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'Pct', type: sql.Decimal(5, 2), value: Math.min(100, Math.max(0, pct)) },
    ],
    txReq
  );
  if (gsRes.recordset[0]?.GradeCode) return gsRes.recordset[0].GradeCode;
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
}

async function listExams(collegeId, { sessionId = null, classId = null, offset = 0, limit = 20 }) {
  const res = await executeQuery(EXAMINATION_SQL.LIST_EXAMS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SessionId', type: sql.Int, value: sessionId },
    { name: 'ClassId', type: sql.Int, value: classId },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

async function findExamById(collegeId, examinationId) {
  const res = await executeQuery(EXAMINATION_SQL.FIND_EXAM_BY_ID, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ExaminationId', type: sql.Int, value: examinationId },
  ]);
  return res.recordset[0] || null;
}

async function createExam(collegeId, data, userId) {
  await assertAcademicHierarchy(collegeId, {
    sessionId: data.sessionId,
    batchId: data.batchId || null,
    classId: data.classId,
    semesterId: data.semesterId || null,
  });
  await assertIdsInCollege(collegeId, 'Subjects', [data.subjectId]);
  if (data.examTypeId) await assertIdsInCollege(collegeId, 'ExamTypeMasters', [data.examTypeId]);
  if (data.gradingId) await assertIdsInCollege(collegeId, 'GradingSystems', [data.gradingId]);
  if (data.passingCriteriaId) await assertIdsInCollege(collegeId, 'PassingCriteria', [data.passingCriteriaId]);

  const res = await executeQuery(EXAMINATION_SQL.CREATE_EXAM, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SessionId', type: sql.Int, value: data.sessionId },
    { name: 'BatchId', type: sql.Int, value: data.batchId || null },
    { name: 'ClassId', type: sql.Int, value: data.classId },
    { name: 'SemesterId', type: sql.Int, value: data.semesterId || null },
    { name: 'SubjectId', type: sql.Int, value: data.subjectId },
    { name: 'ExamTypeId', type: sql.Int, value: data.examTypeId || null },
    { name: 'GradingId', type: sql.Int, value: data.gradingId || null },
    { name: 'PassingCriteriaId', type: sql.Int, value: data.passingCriteriaId || null },
    { name: 'ExamName', type: sql.NVarChar(150), value: data.examName },
    { name: 'ExamType', type: sql.NVarChar(20), value: data.examType || 'INTERNAL' },
    { name: 'ExamDate', type: sql.Date, value: data.examDate },
    { name: 'MaxMarks', type: sql.Decimal(6, 2), value: data.maxMarks ?? 100 },
    { name: 'PassingMarks', type: sql.Decimal(6, 2), value: data.passingMarks ?? 40 },
    { name: 'Status', type: sql.NVarChar(20), value: data.status || 'SCHEDULED' },
    { name: 'CreatedBy', type: sql.Int, value: userId },
  ]);
  return res.recordset[0];
}

async function saveBulkMarks(collegeId, examinationId, entries, userId) {
  const exam = await findExamById(collegeId, examinationId);
  if (!exam) return null;

  await withTransaction(async (txReq) => {
    await assertIdsInCollege(collegeId, 'Students', entries.map((e) => e.studentId), txReq);
    for (const entry of entries) {
      const isAbsent = Boolean(entry.isAbsent);
      const grade = entry.grade || (await computeGrade(collegeId, entry.marksObtained, exam.MaxMarks, isAbsent, txReq));
      await executeQuery(
        EXAMINATION_SQL.UPSERT_MARK,
        [
          { name: 'CollegeId', type: sql.Int, value: collegeId },
          { name: 'ExaminationId', type: sql.Int, value: examinationId },
          { name: 'StudentId', type: sql.Int, value: entry.studentId },
          { name: 'MarksObtained', type: sql.Decimal(6, 2), value: isAbsent ? null : entry.marksObtained },
          { name: 'Grade', type: sql.NVarChar(15), value: grade },
          { name: 'IsAbsent', type: sql.Bit, value: isAbsent ? 1 : 0 },
          { name: 'Remarks', type: sql.NVarChar(300), value: entry.remarks || null },
          { name: 'EnteredByUserId', type: sql.Int, value: userId },
        ],
        txReq
      );
    }
  });
  return true;
}

async function publishExam(collegeId, examinationId) {
  const res = await executeQuery(EXAMINATION_SQL.PUBLISH_EXAM, [
    { name: 'ExaminationId', type: sql.Int, value: examinationId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.recordset[0] || null;
}

async function listMarks(collegeId, { examinationId = null, studentId = null } = {}) {
  const res = await executeQuery(EXAMINATION_SQL.LIST_EXAM_MARKS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ExaminationId', type: sql.Int, value: examinationId },
    { name: 'StudentId', type: sql.Int, value: studentId },
  ]);
  return res.recordset;
}

async function createRevaluation(collegeId, studentId, examMarkId, reason) {
  const res = await executeQuery(EXAMINATION_SQL.CREATE_REVALUATION, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ExamMarkId', type: sql.Int, value: examMarkId },
    { name: 'StudentId', type: sql.Int, value: studentId },
    { name: 'Reason', type: sql.NVarChar(500), value: reason },
  ]);
  return res.recordset[0];
}

async function listRevaluations(collegeId) {
  const res = await executeQuery(EXAMINATION_SQL.LIST_REVALUATIONS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.recordset;
}

module.exports = {
  listExams,
  findExamById,
  createExam,
  saveBulkMarks,
  publishExam,
  listMarks,
  createRevaluation,
  listRevaluations,
};
