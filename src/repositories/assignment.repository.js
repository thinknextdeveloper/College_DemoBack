const { sql, executeQuery } = require('../database/queryExecutor');
const ASSIGNMENT_SQL = require('../sql/assignment.sql');
const { assertIdsInCollege } = require('../utils/tenantGuard.util');
const { BadRequestError, ForbiddenError } = require('../utils/appError');

async function listAssignments(
  collegeId,
  { sessionId = null, classId = null, semesterId = null, subjectId = null, staffId = null, offset = 0, limit = 20 }
) {
  const res = await executeQuery(ASSIGNMENT_SQL.LIST_ASSIGNMENTS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SessionId', type: sql.Int, value: sessionId },
    { name: 'ClassId', type: sql.Int, value: classId },
    { name: 'SemesterId', type: sql.Int, value: semesterId },
    { name: 'SubjectId', type: sql.Int, value: subjectId },
    { name: 'StaffId', type: sql.Int, value: staffId },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

async function listForStudent(collegeId, student) {
  if (!student?.SessionId || !student?.ClassId) return [];
  const res = await executeQuery(ASSIGNMENT_SQL.LIST_FOR_STUDENT, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'StudentId', type: sql.Int, value: student.StudentId },
    { name: 'SessionId', type: sql.Int, value: student.SessionId },
    { name: 'ClassId', type: sql.Int, value: student.ClassId },
    { name: 'SemesterId', type: sql.Int, value: student.SemesterId || null },
    { name: 'SectionId', type: sql.Int, value: student.SectionId || null },
  ]);
  return res.recordset;
}

async function findById(collegeId, assignmentId) {
  const res = await executeQuery(ASSIGNMENT_SQL.FIND_BY_ID, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'AssignmentId', type: sql.Int, value: assignmentId },
  ]);
  return res.recordset[0] || null;
}

async function findSubmissionContext(collegeId, submissionId) {
  const res = await executeQuery(ASSIGNMENT_SQL.FIND_SUBMISSION_CONTEXT, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SubmissionId', type: sql.Int, value: submissionId },
  ]);
  return res.recordset[0] || null;
}

async function createAssignment(collegeId, data, createdBy) {
  await assertIdsInCollege(collegeId, 'AcademicSessions', [data.sessionId]);
  await assertIdsInCollege(collegeId, 'Classes', [data.classId]);
  await assertIdsInCollege(collegeId, 'Subjects', [data.subjectId]);
  if (data.batchId) await assertIdsInCollege(collegeId, 'Batches', [data.batchId]);
  if (data.semesterId) await assertIdsInCollege(collegeId, 'Semesters', [data.semesterId]);
  if (data.sectionId) await assertIdsInCollege(collegeId, 'Sections', [data.sectionId]);
  if (data.targetStudentId) await assertIdsInCollege(collegeId, 'Students', [data.targetStudentId]);
  if (data.staffId) await assertIdsInCollege(collegeId, 'Staff', [data.staffId]);
  if (data.attachmentFileId) await assertIdsInCollege(collegeId, 'FileAttachments', [data.attachmentFileId]);

  const res = await executeQuery(ASSIGNMENT_SQL.CREATE_ASSIGNMENT, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SessionId', type: sql.Int, value: data.sessionId },
    { name: 'BatchId', type: sql.Int, value: data.batchId || null },
    { name: 'ClassId', type: sql.Int, value: data.classId },
    { name: 'SemesterId', type: sql.Int, value: data.semesterId || null },
    { name: 'SectionId', type: sql.Int, value: data.sectionId || null },
    { name: 'SubjectId', type: sql.Int, value: data.subjectId },
    { name: 'TargetStudentId', type: sql.Int, value: data.targetStudentId || null },
    { name: 'StaffId', type: sql.Int, value: data.staffId || null },
    { name: 'Title', type: sql.NVarChar(200), value: data.title },
    { name: 'Description', type: sql.NVarChar(sql.MAX), value: data.description || null },
    { name: 'AttachmentFileId', type: sql.Int, value: data.attachmentFileId || null },
    { name: 'StartDate', type: sql.Date, value: data.startDate || new Date().toISOString().slice(0, 10) },
    { name: 'DueDate', type: sql.DateTime2, value: data.dueDate },
    { name: 'MaxMarks', type: sql.Decimal(6, 2), value: data.maxMarks ?? 10 },
    { name: 'CreatedBy', type: sql.Int, value: createdBy },
  ]);
  return res.recordset[0];
}

async function listSubmissions(collegeId, assignmentId) {
  const res = await executeQuery(ASSIGNMENT_SQL.LIST_SUBMISSIONS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'AssignmentId', type: sql.Int, value: assignmentId },
  ]);
  return res.recordset;
}

function isStudentEligibleForAssignment(student, assignment) {
  if (!student || !assignment) return false;
  if (assignment.SessionId !== student.SessionId) return false;
  if (assignment.ClassId !== student.ClassId) return false;
  if (assignment.SectionId && assignment.SectionId !== student.SectionId) return false;
  if (assignment.SemesterId && assignment.SemesterId !== student.SemesterId) return false;
  if (assignment.TargetStudentId && assignment.TargetStudentId !== student.StudentId) return false;
  return true;
}

async function submitAssignment(collegeId, assignmentId, studentOrId, data) {
  const assignment = await findById(collegeId, assignmentId);
  if (!assignment) return null;

  const student = typeof studentOrId === 'object' ? studentOrId : null;
  const studentId = student ? student.StudentId : studentOrId;

  if (student && !isStudentEligibleForAssignment(student, assignment)) {
    throw new ForbiddenError('You are not eligible to submit this assignment');
  }

  const now = new Date();
  const due = new Date(assignment.DueDate);
  if (now > due) {
    throw new BadRequestError('Submission deadline has passed for this assignment');
  }

  const submissionText = data.submissionText ? String(data.submissionText).trim() : null;
  const attachmentFileId = data.attachmentFileId ? parseInt(data.attachmentFileId, 10) : null;
  if (!submissionText && !attachmentFileId) {
    throw new BadRequestError('Please enter an answer or upload a submission file');
  }
  if (attachmentFileId) {
    await assertIdsInCollege(collegeId, 'FileAttachments', [attachmentFileId]);
  }

  const existingRes = await executeQuery(
    `SELECT TOP 1 Status FROM dbo.AssignmentSubmissions WHERE AssignmentId = @AssignmentId AND StudentId = @StudentId AND CollegeId = @CollegeId`,
    [
      { name: 'AssignmentId', type: sql.Int, value: assignmentId },
      { name: 'StudentId', type: sql.Int, value: studentId },
      { name: 'CollegeId', type: sql.Int, value: collegeId },
    ]
  );
  if (existingRes.recordset[0]?.Status === 'CHECKED') {
    throw new BadRequestError('This assignment has already been evaluated and cannot be resubmitted');
  }

  await executeQuery(ASSIGNMENT_SQL.UPSERT_SUBMISSION, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'AssignmentId', type: sql.Int, value: assignmentId },
    { name: 'StudentId', type: sql.Int, value: studentId },
    { name: 'SubmissionText', type: sql.NVarChar(sql.MAX), value: submissionText },
    { name: 'AttachmentFileId', type: sql.Int, value: attachmentFileId },
    { name: 'IsLate', type: sql.Bit, value: 0 },
  ]);

  const savedRes = await executeQuery(
    `SELECT TOP 1 * FROM dbo.AssignmentSubmissions WHERE AssignmentId = @AssignmentId AND StudentId = @StudentId AND CollegeId = @CollegeId`,
    [
      { name: 'AssignmentId', type: sql.Int, value: assignmentId },
      { name: 'StudentId', type: sql.Int, value: studentId },
      { name: 'CollegeId', type: sql.Int, value: collegeId },
    ]
  );
  return savedRes.recordset[0] || { assignmentId, studentId, isLate: false, status: 'SUBMITTED' };
}

async function gradeSubmission(collegeId, submissionId, data, actorUserId) {
  const res = await executeQuery(ASSIGNMENT_SQL.GRADE_SUBMISSION, [
    { name: 'SubmissionId', type: sql.Int, value: submissionId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'MarksObtained', type: sql.Decimal(6, 2), value: data.marksObtained },
    { name: 'Grade', type: sql.NVarChar(15), value: data.grade || null },
    { name: 'TeacherFeedback', type: sql.NVarChar(500), value: data.teacherFeedback || null },
    { name: 'CheckedByUserId', type: sql.Int, value: actorUserId },
  ]);
  return res.recordset[0] || null;
}

async function softDelete(collegeId, assignmentId) {
  const res = await executeQuery(ASSIGNMENT_SQL.SOFT_DELETE, [
    { name: 'AssignmentId', type: sql.Int, value: assignmentId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.rowsAffected[0] > 0;
}

module.exports = {
  listAssignments,
  listForStudent,
  findById,
  findSubmissionContext,
  isStudentEligibleForAssignment,
  createAssignment,
  listSubmissions,
  submitAssignment,
  gradeSubmission,
  softDelete,
};
