const { sql, executeQuery } = require('../database/queryExecutor');
const AUDIT_SQL = require('../sql/audit.sql');
const { BadRequestError } = require('../utils/appError');

function validateOptionalDate(val, label) {
  if (!val) return null;
  const s = String(val).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw new BadRequestError(`Invalid ${label} format. Use YYYY-MM-DD.`);
  }
  return s;
}

async function logActivity({
  collegeId = null,
  userId = null,
  moduleCode,
  actionType,
  entityType,
  entityId = null,
  oldValues = null,
  newValues = null,
  ipAddress = null,
  userAgent = null,
}, txReq = null) {
  await executeQuery(
    AUDIT_SQL.INSERT_ACTIVITY_LOG,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId || null },
      { name: 'UserId', type: sql.Int, value: userId || null },
      { name: 'ModuleCode', type: sql.NVarChar(50), value: moduleCode },
      { name: 'ActionType', type: sql.NVarChar(40), value: actionType },
      { name: 'EntityType', type: sql.NVarChar(50), value: entityType },
      { name: 'EntityId', type: sql.NVarChar(50), value: entityId != null ? String(entityId) : null },
      { name: 'OldValuesJson', type: sql.NVarChar(sql.MAX), value: oldValues ? JSON.stringify(oldValues) : null },
      { name: 'NewValuesJson', type: sql.NVarChar(sql.MAX), value: newValues ? JSON.stringify(newValues) : null },
      { name: 'IpAddress', type: sql.NVarChar(64), value: ipAddress || null },
      { name: 'UserAgent', type: sql.NVarChar(500), value: userAgent || null },
    ],
    txReq
  );
}

async function listActivityLogs({
  collegeId = null,
  moduleCode = null,
  actionType = null,
  entityType = null,
  fromDate = null,
  toDate = null,
  search = null,
  offset = 0,
  limit = 20,
}) {
  const cleanFrom = validateOptionalDate(fromDate, 'fromDate');
  const cleanTo = validateOptionalDate(toDate, 'toDate');
  if (cleanFrom && cleanTo && cleanFrom > cleanTo) {
    throw new BadRequestError('fromDate cannot be after toDate');
  }
  const res = await executeQuery(AUDIT_SQL.LIST_ACTIVITY_LOGS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    { name: 'ModuleCode', type: sql.NVarChar(50), value: moduleCode || null },
    { name: 'ActionType', type: sql.NVarChar(40), value: actionType || null },
    { name: 'EntityType', type: sql.NVarChar(50), value: entityType || null },
    { name: 'FromDate', type: sql.Date, value: cleanFrom },
    { name: 'ToDate', type: sql.Date, value: cleanTo },
    { name: 'Search', type: sql.NVarChar(100), value: search || null },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

async function listLoginHistory({
  collegeId = null,
  userId = null,
  username = null,
  status = null,
  fromDate = null,
  toDate = null,
  search = null,
  offset = 0,
  limit = 20,
}) {
  const cleanFrom = validateOptionalDate(fromDate, 'fromDate');
  const cleanTo = validateOptionalDate(toDate, 'toDate');
  if (cleanFrom && cleanTo && cleanFrom > cleanTo) {
    throw new BadRequestError('fromDate cannot be after toDate');
  }
  const res = await executeQuery(AUDIT_SQL.LIST_LOGIN_HISTORY, [
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    { name: 'UserId', type: sql.Int, value: userId || null },
    { name: 'Username', type: sql.NVarChar(100), value: username || null },
    { name: 'Status', type: sql.NVarChar(20), value: status || null },
    { name: 'FromDate', type: sql.Date, value: cleanFrom },
    { name: 'ToDate', type: sql.Date, value: cleanTo },
    { name: 'Search', type: sql.NVarChar(100), value: search || null },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

module.exports = {
  logActivity,
  listActivityLogs,
  listLoginHistory,
};
