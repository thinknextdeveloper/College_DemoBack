const { sql, executeQuery } = require('../database/queryExecutor');
const COMMUNICATION_SQL = require('../sql/communication.sql');

async function listNotices(collegeId, audience = null) {
  const res = await executeQuery(COMMUNICATION_SQL.LIST_NOTICES, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Audience', type: sql.NVarChar(20), value: audience },
  ]);
  return res.recordset;
}

async function createNotice(collegeId, data, createdBy) {
  const res = await executeQuery(COMMUNICATION_SQL.CREATE_NOTICE, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'TargetAudience', type: sql.NVarChar(20), value: data.targetAudience || 'ALL' },
    { name: 'ClassId', type: sql.Int, value: data.classId || null },
    { name: 'Title', type: sql.NVarChar(200), value: data.title },
    { name: 'Content', type: sql.NVarChar(sql.MAX), value: data.content },
    { name: 'AttachmentFileId', type: sql.Int, value: data.attachmentFileId || null },
    { name: 'PublishDate', type: sql.Date, value: data.publishDate || new Date().toISOString().slice(0, 10) },
    { name: 'ExpiryDate', type: sql.Date, value: data.expiryDate || null },
    { name: 'CreatedBy', type: sql.Int, value: createdBy },
  ]);
  return res.recordset[0];
}

async function listUserNotifications(collegeId, userId) {
  const res = await executeQuery(COMMUNICATION_SQL.LIST_USER_NOTIFICATIONS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    { name: 'UserId', type: sql.Int, value: userId },
  ]);
  return res.recordset;
}

async function markNotificationRead(userId, notificationId) {
  await executeQuery(COMMUNICATION_SQL.MARK_NOTIFICATION_READ, [
    { name: 'UserId', type: sql.Int, value: userId },
    { name: 'NotificationId', type: sql.BigInt, value: notificationId },
  ]);
}

async function listLeaves(collegeId, { userId = null, applicantType = null } = {}) {
  const res = await executeQuery(COMMUNICATION_SQL.LIST_LEAVES, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'UserId', type: sql.Int, value: userId },
    { name: 'ApplicantType', type: sql.NVarChar(15), value: applicantType },
  ]);
  return res.recordset;
}

async function createLeave(collegeId, data) {
  const res = await executeQuery(COMMUNICATION_SQL.CREATE_LEAVE, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ApplicantType', type: sql.NVarChar(15), value: data.applicantType },
    { name: 'UserId', type: sql.Int, value: data.userId },
    { name: 'StaffId', type: sql.Int, value: data.staffId || null },
    { name: 'StudentId', type: sql.Int, value: data.studentId || null },
    { name: 'FromDate', type: sql.Date, value: data.fromDate },
    { name: 'ToDate', type: sql.Date, value: data.toDate },
    { name: 'Reason', type: sql.NVarChar(500), value: data.reason },
  ]);
  return res.recordset[0];
}

async function decideLeave(collegeId, leaveId, approvalStatus, remarks, actorUserId) {
  const res = await executeQuery(COMMUNICATION_SQL.DECIDE_LEAVE, [
    { name: 'LeaveId', type: sql.Int, value: leaveId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ApprovalStatus', type: sql.NVarChar(20), value: approvalStatus },
    { name: 'ReviewedByUserId', type: sql.Int, value: actorUserId },
    { name: 'ReviewRemarks', type: sql.NVarChar(300), value: remarks || null },
  ]);
  return res.recordset[0] || null;
}

module.exports = {
  listNotices,
  createNotice,
  listUserNotifications,
  markNotificationRead,
  listLeaves,
  createLeave,
  decideLeave,
};
