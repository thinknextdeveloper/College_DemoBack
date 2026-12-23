const { sql, executeQuery } = require('../database/queryExecutor');
const AUTH_SQL = require('../sql/auth.sql');

async function findUserForLogin(username, collegeCode = null) {
  const res = await executeQuery(AUTH_SQL.FIND_USER_FOR_LOGIN, [
    { name: 'Username', type: sql.NVarChar(100), value: username },
    { name: 'CollegeCode', type: sql.NVarChar(30), value: collegeCode || null },
  ]);
  return res.recordset[0] || null;
}

async function findUserContextById(userId) {
  const res = await executeQuery(AUTH_SQL.FIND_USER_CONTEXT_BY_ID, [
    { name: 'UserId', type: sql.Int, value: userId },
  ]);
  return res.recordset[0] || null;
}

async function updateLastLogin(userId) {
  await executeQuery(AUTH_SQL.UPDATE_LAST_LOGIN, [
    { name: 'UserId', type: sql.Int, value: userId },
  ]);
}

async function updatePassword(userId, passwordHash) {
  await executeQuery(AUTH_SQL.UPDATE_PASSWORD, [
    { name: 'UserId', type: sql.Int, value: userId },
    { name: 'PasswordHash', type: sql.NVarChar(255), value: passwordHash },
  ]);
}

async function insertSession({ sessionId, userId, collegeId, refreshTokenHash, ipAddress, userAgent, expiresAt }) {
  await executeQuery(AUTH_SQL.INSERT_SESSION, [
    { name: 'SessionId', type: sql.UniqueIdentifier, value: sessionId },
    { name: 'UserId', type: sql.Int, value: userId },
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    { name: 'RefreshTokenHash', type: sql.NVarChar(128), value: refreshTokenHash },
    { name: 'IpAddress', type: sql.NVarChar(64), value: ipAddress || null },
    { name: 'UserAgent', type: sql.NVarChar(500), value: userAgent || null },
    { name: 'ExpiresAt', type: sql.DateTime2, value: expiresAt },
  ]);
}

async function findActiveSession(sessionId) {
  const res = await executeQuery(AUTH_SQL.FIND_ACTIVE_SESSION, [
    { name: 'SessionId', type: sql.UniqueIdentifier, value: sessionId },
  ]);
  return res.recordset[0] || null;
}

async function rotateSessionToken(sessionId, refreshTokenHash, expiresAt) {
  await executeQuery(AUTH_SQL.ROTATE_SESSION_TOKEN, [
    { name: 'SessionId', type: sql.UniqueIdentifier, value: sessionId },
    { name: 'RefreshTokenHash', type: sql.NVarChar(128), value: refreshTokenHash },
    { name: 'ExpiresAt', type: sql.DateTime2, value: expiresAt },
  ]);
}

async function revokeSession(sessionId) {
  await executeQuery(AUTH_SQL.REVOKE_SESSION, [
    { name: 'SessionId', type: sql.UniqueIdentifier, value: sessionId },
  ]);
}

async function insertLoginHistory({ userId, collegeId, collegeCodeAttempted, usernameAttempted, status, failureReason, ipAddress, userAgent }) {
  await executeQuery(AUTH_SQL.INSERT_LOGIN_HISTORY, [
    { name: 'UserId', type: sql.Int, value: userId || null },
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    { name: 'CollegeCodeAttempted', type: sql.NVarChar(30), value: collegeCodeAttempted || null },
    { name: 'UsernameAttempted', type: sql.NVarChar(100), value: usernameAttempted },
    { name: 'Status', type: sql.NVarChar(20), value: status },
    { name: 'FailureReason', type: sql.NVarChar(200), value: failureReason || null },
    { name: 'IpAddress', type: sql.NVarChar(64), value: ipAddress || null },
    { name: 'UserAgent', type: sql.NVarChar(500), value: userAgent || null },
  ]);
}

async function findActiveUserTypes() {
  const res = await executeQuery(AUTH_SQL.FIND_ACTIVE_USER_TYPES);
  return res.recordset.map((r) => r.UserType);
}

async function listLoginPortals() {
  const res = await executeQuery(AUTH_SQL.LIST_LOGIN_PORTALS);
  return res.recordset;
}

async function getPublicSystemConfig() {
  const res = await executeQuery(AUTH_SQL.GET_PUBLIC_SYSTEM_CONFIG);
  const out = {};
  for (const row of res.recordset) {
    out[row.ConfigKey] = row.ConfigValue;
  }
  return out;
}

module.exports = {
  findUserForLogin,
  findUserContextById,
  findActiveUserTypes,
  listLoginPortals,
  getPublicSystemConfig,
  updateLastLogin,
  updatePassword,
  insertSession,
  findActiveSession,
  rotateSessionToken,
  revokeSession,
  insertLoginHistory,
};
