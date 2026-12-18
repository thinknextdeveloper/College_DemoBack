const { sql, executeQuery } = require('../database/queryExecutor');
const EMAIL_SQL = require('../sql/email.sql');

async function getCollegeBranding(collegeId) {
  if (!collegeId) return null;
  const res = await executeQuery(EMAIL_SQL.GET_COLLEGE_BRANDING, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.recordset[0] || null;
}

async function insertEmailLog({ collegeId = null, userId = null, recipientEmail, subject, templateCode, status = 'QUEUED', maxAttempts = 3, metadata = null }) {
  const res = await executeQuery(EMAIL_SQL.INSERT_EMAIL_LOG, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'UserId', type: sql.Int, value: userId },
    { name: 'RecipientEmail', type: sql.NVarChar(200), value: recipientEmail },
    { name: 'Subject', type: sql.NVarChar(300), value: subject },
    { name: 'TemplateCode', type: sql.NVarChar(60), value: templateCode },
    { name: 'Status', type: sql.NVarChar(20), value: status },
    { name: 'MaxAttempts', type: sql.Int, value: maxAttempts },
    { name: 'MetadataJson', type: sql.NVarChar(sql.MAX), value: metadata ? JSON.stringify(metadata) : null },
  ]);
  return res.recordset[0];
}

async function updateEmailLogStatus(emailLogId, { status, attemptCount, messageId = null, errorMessage = null }) {
  await executeQuery(EMAIL_SQL.UPDATE_EMAIL_LOG_STATUS, [
    { name: 'EmailLogId', type: sql.BigInt, value: emailLogId },
    { name: 'Status', type: sql.NVarChar(20), value: status },
    { name: 'AttemptCount', type: sql.Int, value: attemptCount },
    { name: 'MessageId', type: sql.NVarChar(255), value: messageId },
    { name: 'ErrorMessage', type: sql.NVarChar(1000), value: errorMessage ? String(errorMessage).slice(0, 1000) : null },
  ]);
}

async function listEmailLogs({ collegeId = null, status = null, templateCode = null, search = null, offset = 0, limit = 20 }) {
  const res = await executeQuery(EMAIL_SQL.LIST_EMAIL_LOGS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Status', type: sql.NVarChar(20), value: status },
    { name: 'TemplateCode', type: sql.NVarChar(60), value: templateCode },
    { name: 'Search', type: sql.NVarChar(100), value: search },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

module.exports = {
  getCollegeBranding,
  insertEmailLog,
  updateEmailLogStatus,
  listEmailLogs,
};
