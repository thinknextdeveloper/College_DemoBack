const { sql, executeQuery } = require('../database/queryExecutor');
const AUDIT_SQL = require('../sql/audit.sql');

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

async function listActivityLogs({ collegeId = null, moduleCode = null, search = null, offset = 0, limit = 20 }) {
  const res = await executeQuery(AUDIT_SQL.LIST_ACTIVITY_LOGS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    { name: 'ModuleCode', type: sql.NVarChar(50), value: moduleCode || null },
    { name: 'Search', type: sql.NVarChar(100), value: search || null },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

async function listLoginHistory({ collegeId = null, status = null, search = null, offset = 0, limit = 20 }) {
  const res = await executeQuery(AUDIT_SQL.LIST_LOGIN_HISTORY, [
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    { name: 'Status', type: sql.NVarChar(20), value: status || null },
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
