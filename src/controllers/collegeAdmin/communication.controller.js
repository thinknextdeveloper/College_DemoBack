const asyncHandler = require('../../utils/asyncHandler');
const { sql, executeQuery } = require('../../database/queryExecutor');
const commRepo = require('../../repositories/communication.repository');
const emailRepo = require('../../repositories/email.repository');
const { sendBrandedEmailAsync } = require('../../services/email.service');
const { parsePagination } = require('../../utils/pagination.util');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError } = require('../../utils/appError');

const listNotices = asyncHandler(async (req, res) => {
  const rows = await commRepo.listNotices(req.tenant.collegeId, req.query.audience || null);
  return sendSuccess(res, { data: rows });
});

const createNotice = asyncHandler(async (req, res) => {
  const created = await commRepo.createNotice(req.tenant.collegeId, req.body, req.user.userId);

  // Asynchronously notify target audience members via branded email
  const audience = created.TargetAudience || 'ALL';
  executeQuery(
    `SELECT u.UserId, u.FullName, u.Email, u.UserType
     FROM dbo.Users u
     WHERE u.CollegeId = @CollegeId AND u.IsDeleted = 0 AND u.IsActive = 1 AND u.Email IS NOT NULL
       AND (
         @Audience = N'ALL'
         OR (@Audience = N'STAFF' AND u.UserType IN (N'STAFF', N'HOD'))
         OR (@Audience = N'STUDENT' AND u.UserType = N'STUDENT')
         OR (@Audience = N'CLASS' AND EXISTS (
           SELECT 1 FROM dbo.Students st WHERE st.UserId = u.UserId AND st.ClassId = @ClassId AND st.IsDeleted = 0
         ))
       );`,
    [
      { name: 'CollegeId', type: sql.Int, value: req.tenant.collegeId },
      { name: 'Audience', type: sql.NVarChar(20), value: audience },
      { name: 'ClassId', type: sql.Int, value: created.ClassId || null },
    ]
  ).then((uRes) => {
    for (const u of uRes.recordset) {
      const isStaff = u.UserType === 'STAFF' || u.UserType === 'HOD';
      sendBrandedEmailAsync({
        collegeId: req.tenant.collegeId,
        userId: u.UserId,
        to: u.Email,
        templateCode: isStaff && audience === 'STAFF' ? 'STAFF_NOTIFICATION' : 'COLLEGE_ANNOUNCEMENT',
        templateData: isStaff && audience === 'STAFF'
          ? { staffName: u.FullName, subject: `Staff Notice: ${created.Title}`, heading: created.Title, paragraphs: [created.Content] }
          : { title: created.Title, content: created.Content, targetAudience: audience, publishDate: String(created.PublishDate || '').slice(0, 10) },
      }).catch(() => { });
    }
  }).catch(() => { });

  return sendCreated(res, created, 'Notice published');
});

const listLeaves = asyncHandler(async (req, res) => {
  const rows = await commRepo.listLeaves(req.tenant.collegeId, {
    applicantType: req.query.applicantType || null,
  });
  return sendSuccess(res, { data: rows });
});

const decideLeave = asyncHandler(async (req, res) => {
  const decision = req.body.approvalStatus === 'REJECTED' ? 'REJECTED' : 'APPROVED';
  const updated = await commRepo.decideLeave(
    req.tenant.collegeId,
    parseInt(req.params.id, 10),
    decision,
    req.body.reviewRemarks || null,
    req.user.userId
  );
  if (!updated) throw new NotFoundError('Leave application not found');

  executeQuery(
    `SELECT TOP 1 UserId, FullName, Email FROM dbo.Users WHERE UserId = @UserId AND CollegeId = @CollegeId AND IsDeleted = 0`,
    [
      { name: 'UserId', type: sql.Int, value: updated.UserId },
      { name: 'CollegeId', type: sql.Int, value: req.tenant.collegeId },
    ]
  ).then((uRes) => {
    const u = uRes.recordset[0];
    if (u?.Email) {
      sendBrandedEmailAsync({
        collegeId: req.tenant.collegeId,
        userId: u.UserId,
        to: u.Email,
        templateCode: 'LEAVE_STATUS',
        templateData: {
          applicantName: u.FullName,
          fromDate: String(updated.FromDate || '').slice(0, 10),
          toDate: String(updated.ToDate || '').slice(0, 10),
          approvalStatus: updated.ApprovalStatus,
          reviewRemarks: updated.ReviewRemarks,
        },
      }).catch(() => { });
    }
  }).catch(() => { });

  return sendSuccess(res, { data: updated, message: `Leave ${decision.toLowerCase()}` });
});

const listEmailLogs = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await emailRepo.listEmailLogs({
    collegeId: req.tenant.collegeId,
    status: req.query.status || null,
    templateCode: req.query.templateCode || null,
    search: req.query.search || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

module.exports = {
  listNotices,
  createNotice,
  listLeaves,
  decideLeave,
  listEmailLogs,
};
