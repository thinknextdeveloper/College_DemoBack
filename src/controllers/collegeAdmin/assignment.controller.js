const asyncHandler = require('../../utils/asyncHandler');
const { sql, executeQuery } = require('../../database/queryExecutor');
const assignmentRepo = require('../../repositories/assignment.repository');
const { sendBrandedEmailAsync } = require('../../services/email.service');
const { parsePagination } = require('../../utils/pagination.util');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError, ForbiddenError, BadRequestError } = require('../../utils/appError');
const { USER_TYPES } = require('../../config/constants');

async function verifyStaffAssignmentAccess(collegeId, user, { classId, subjectId, sectionId = null }) {
  if (user.userType !== USER_TYPES.STAFF) return;
  if (!user.staffId) {
    throw new ForbiddenError('Staff profile is required to manage assignments');
  }

  const res = await executeQuery(
    `SELECT TOP 1 AllocationId
     FROM dbo.StaffSubjectAllocations
     WHERE CollegeId = @CollegeId
       AND StaffId = @StaffId
       AND ClassId = @ClassId
       AND SubjectId = @SubjectId
       AND (@SectionId IS NULL OR SectionId IS NULL OR SectionId = @SectionId)
       AND IsActive = 1;`,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'StaffId', type: sql.Int, value: user.staffId },
      { name: 'ClassId', type: sql.Int, value: classId },
      { name: 'SubjectId', type: sql.Int, value: subjectId },
      { name: 'SectionId', type: sql.Int, value: sectionId },
    ]
  );

  if (!res.recordset.length) {
    throw new ForbiddenError('You can only access assignments and submissions for your assigned classes and subjects');
  }
}

const listAssignments = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const staffFilter = req.user.userType === USER_TYPES.STAFF
    ? req.user.staffId || -1
    : (req.query.staffId ? parseInt(req.query.staffId, 10) : null);

  const { rows, total } = await assignmentRepo.listAssignments(req.tenant.collegeId, {
    sessionId: req.query.sessionId ? parseInt(req.query.sessionId, 10) : null,
    classId: req.query.classId ? parseInt(req.query.classId, 10) : null,
    semesterId: req.query.semesterId ? parseInt(req.query.semesterId, 10) : null,
    subjectId: req.query.subjectId ? parseInt(req.query.subjectId, 10) : null,
    staffId: staffFilter,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const createAssignment = asyncHandler(async (req, res) => {
  const collegeId = req.tenant.collegeId;
  await verifyStaffAssignmentAccess(collegeId, req.user, {
    classId: Number(req.body.classId),
    subjectId: Number(req.body.subjectId),
    sectionId: req.body.sectionId ? Number(req.body.sectionId) : null,
  });

  const created = await assignmentRepo.createAssignment(
    collegeId,
    { ...req.body, staffId: req.body.staffId || req.user.staffId || null },
    req.user.userId
  );

  const stuRes = await executeQuery(
    `SELECT s.StudentId, s.UserId, s.StudentName, s.Email, sub.SubjectName
     FROM dbo.Students s
     CROSS JOIN (SELECT TOP 1 SubjectName FROM dbo.Subjects WHERE SubjectId = @SubjectId AND CollegeId = @CollegeId) sub
     WHERE s.CollegeId = @CollegeId AND s.IsDeleted = 0 AND s.Status = N'ACTIVE'
       AND s.SessionId = @SessionId
       AND s.ClassId = @ClassId
       AND (@SemesterId IS NULL OR s.SemesterId = @SemesterId)
       AND (@SectionId IS NULL OR s.SectionId = @SectionId)
       AND (@TargetStudentId IS NULL OR s.StudentId = @TargetStudentId)
       AND s.Email IS NOT NULL;`,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'SessionId', type: sql.Int, value: created.SessionId },
      { name: 'ClassId', type: sql.Int, value: created.ClassId },
      { name: 'SemesterId', type: sql.Int, value: created.SemesterId || null },
      { name: 'SectionId', type: sql.Int, value: created.SectionId || null },
      { name: 'TargetStudentId', type: sql.Int, value: created.TargetStudentId || null },
      { name: 'SubjectId', type: sql.Int, value: created.SubjectId },
    ]
  );

  const emailSummary = { eligibleWithEmail: stuRes.recordset.length, queued: 0, skipped: 0, failed: 0 };
  for (const s of stuRes.recordset) {
    try {
      const dispatch = await sendBrandedEmailAsync({
        collegeId,
        userId: s.UserId,
        to: s.Email,
        templateCode: 'ASSIGNMENT_NOTIFICATION',
        templateData: {
          action: 'CREATED',
          studentName: s.StudentName,
          title: created.Title,
          subjectName: s.SubjectName,
          dueDate: String(created.DueDate || '').slice(0, 16),
          maxMarks: created.MaxMarks,
        },
      });
      if (dispatch?.queued) emailSummary.queued += 1;
      else emailSummary.skipped += 1;
    } catch {
      emailSummary.failed += 1;
    }
  }

  return sendCreated(res, { ...created, emailSummary }, 'Assignment created');
});

const listSubmissions = asyncHandler(async (req, res) => {
  const collegeId = req.tenant.collegeId;
  const assignmentId = parseInt(req.params.id, 10);
  const assignment = await assignmentRepo.findById(collegeId, assignmentId);
  if (!assignment) throw new NotFoundError('Assignment not found');

  await verifyStaffAssignmentAccess(collegeId, req.user, {
    classId: assignment.ClassId,
    subjectId: assignment.SubjectId,
    sectionId: assignment.SectionId,
  });

  const rows = await assignmentRepo.listSubmissions(collegeId, assignmentId);
  return sendSuccess(res, { data: rows });
});

const gradeSubmission = asyncHandler(async (req, res) => {
  const collegeId = req.tenant.collegeId;
  const submissionId = parseInt(req.params.submissionId, 10);
  const subCtx = await assignmentRepo.findSubmissionContext(collegeId, submissionId);
  if (!subCtx) throw new NotFoundError('Submission not found');

  await verifyStaffAssignmentAccess(collegeId, req.user, {
    classId: subCtx.ClassId,
    subjectId: subCtx.SubjectId,
    sectionId: subCtx.SectionId,
  });

  const marksObtained = Number(req.body.marksObtained);
  if (!Number.isFinite(marksObtained) || marksObtained < 0 || marksObtained > Number(subCtx.MaxMarks)) {
    throw new BadRequestError(`Marks obtained must be between 0 and ${subCtx.MaxMarks}`);
  }

  const graded = await assignmentRepo.gradeSubmission(
    collegeId,
    submissionId,
    {
      marksObtained,
      grade: req.body.grade || null,
      teacherFeedback: req.body.teacherFeedback || null,
    },
    req.user.userId
  );
  if (!graded) throw new NotFoundError('Submission not found');

  let emailDelivery = { attempted: false, status: 'NO_EMAIL' };
  if (subCtx.Email) {
    try {
      const dispatch = await sendBrandedEmailAsync({
        collegeId,
        userId: subCtx.StudentUserId,
        to: subCtx.Email,
        templateCode: 'ASSIGNMENT_NOTIFICATION',
        templateData: {
          action: 'GRADED',
          studentName: subCtx.StudentName,
          title: subCtx.Title,
          subjectName: subCtx.SubjectName,
          dueDate: String(subCtx.DueDate || '').slice(0, 16),
          maxMarks: subCtx.MaxMarks,
          marksObtained,
        },
      });
      emailDelivery = {
        attempted: dispatch?.queued === true,
        status: dispatch?.status || 'SKIPPED',
        emailLogId: dispatch?.emailLogId || null,
      };
    } catch (err) {
      emailDelivery = { attempted: false, status: 'FAILED', error: err.message };
    }
  }

  return sendSuccess(res, { data: { ...graded, emailDelivery }, message: 'Submission checked and graded' });
});

const deleteAssignment = asyncHandler(async (req, res) => {
  const collegeId = req.tenant.collegeId;
  const assignmentId = parseInt(req.params.id, 10);
  const assignment = await assignmentRepo.findById(collegeId, assignmentId);
  if (!assignment) throw new NotFoundError('Assignment not found');

  await verifyStaffAssignmentAccess(collegeId, req.user, {
    classId: assignment.ClassId,
    subjectId: assignment.SubjectId,
    sectionId: assignment.SectionId,
  });

  await assignmentRepo.softDelete(collegeId, assignmentId);
  return sendSuccess(res, { message: 'Assignment deleted' });
});

module.exports = {
  listAssignments,
  createAssignment,
  listSubmissions,
  gradeSubmission,
  deleteAssignment,
};
