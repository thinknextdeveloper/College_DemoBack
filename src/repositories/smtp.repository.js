const { sql, executeQuery } = require('../database/queryExecutor');
const { withTransaction } = require('../database/transaction');
const SMTP_SQL = require('../sql/smtp.sql');

async function listConfigs() {
  const res = await executeQuery(SMTP_SQL.LIST_CONFIGS);
  return res.recordset;
}

async function findPublicById(smtpConfigId, txReq = null) {
  const res = await executeQuery(
    SMTP_SQL.FIND_PUBLIC_BY_ID,
    [{ name: 'SmtpConfigId', type: sql.Int, value: smtpConfigId }],
    txReq
  );
  return res.recordset[0] || null;
}

async function findInternalById(smtpConfigId) {
  const res = await executeQuery(SMTP_SQL.FIND_INTERNAL_BY_ID, [
    { name: 'SmtpConfigId', type: sql.Int, value: smtpConfigId },
  ]);
  return res.recordset[0] || null;
}

async function findActiveDefaultInternal() {
  const res = await executeQuery(SMTP_SQL.FIND_ACTIVE_DEFAULT_INTERNAL);
  return res.recordset[0] || null;
}

async function createConfig(data, passwordEncrypted, actorUserId) {
  return withTransaction(async (txReq) => {
    if (data.isDefault) {
      await executeQuery(SMTP_SQL.CLEAR_DEFAULT, [], txReq);
    }
    const res = await executeQuery(
      SMTP_SQL.CREATE_CONFIG,
      [
        { name: 'ConfigName', type: sql.NVarChar(100), value: data.configName },
        { name: 'Provider', type: sql.NVarChar(40), value: data.provider },
        { name: 'Host', type: sql.NVarChar(200), value: data.host },
        { name: 'Port', type: sql.Int, value: data.port },
        { name: 'EncryptionType', type: sql.NVarChar(20), value: data.encryptionType },
        { name: 'Secure', type: sql.Bit, value: data.secure ? 1 : 0 },
        { name: 'Username', type: sql.NVarChar(200), value: data.username },
        { name: 'PasswordEncrypted', type: sql.NVarChar(sql.MAX), value: passwordEncrypted },
        { name: 'FromEmail', type: sql.NVarChar(200), value: data.fromEmail },
        { name: 'FromName', type: sql.NVarChar(150), value: data.fromName },
        { name: 'IsDefault', type: sql.Bit, value: data.isDefault ? 1 : 0 },
        { name: 'IsEnabled', type: sql.Bit, value: data.isEnabled ? 1 : 0 },
        { name: 'CreatedBy', type: sql.Int, value: actorUserId },
      ],
      txReq
    );
    return findPublicById(res.recordset[0].SmtpConfigId, txReq);
  });
}

async function updateConfig(smtpConfigId, data, passwordEncrypted = null) {
  return withTransaction(async (txReq) => {
    if (data.isDefault) {
      await executeQuery(SMTP_SQL.CLEAR_DEFAULT, [], txReq);
    }
    const res = await executeQuery(
      SMTP_SQL.UPDATE_CONFIG,
      [
        { name: 'SmtpConfigId', type: sql.Int, value: smtpConfigId },
        { name: 'ConfigName', type: sql.NVarChar(100), value: data.configName },
        { name: 'Provider', type: sql.NVarChar(40), value: data.provider },
        { name: 'Host', type: sql.NVarChar(200), value: data.host },
        { name: 'Port', type: sql.Int, value: data.port },
        { name: 'EncryptionType', type: sql.NVarChar(20), value: data.encryptionType },
        { name: 'Secure', type: sql.Bit, value: data.secure ? 1 : 0 },
        { name: 'Username', type: sql.NVarChar(200), value: data.username },
        { name: 'PasswordEncrypted', type: sql.NVarChar(sql.MAX), value: passwordEncrypted },
        { name: 'FromEmail', type: sql.NVarChar(200), value: data.fromEmail },
        { name: 'FromName', type: sql.NVarChar(150), value: data.fromName },
        { name: 'IsDefault', type: sql.Bit, value: data.isDefault ? 1 : 0 },
        { name: 'IsEnabled', type: sql.Bit, value: data.isEnabled ? 1 : 0 },
      ],
      txReq
    );
    if (!res.rowsAffected[0]) return null;
    return findPublicById(smtpConfigId, txReq);
  });
}

async function setDefaultConfig(smtpConfigId) {
  return withTransaction(async (txReq) => {
    await executeQuery(SMTP_SQL.CLEAR_DEFAULT, [], txReq);
    const res = await executeQuery(
      SMTP_SQL.SET_DEFAULT,
      [{ name: 'SmtpConfigId', type: sql.Int, value: smtpConfigId }],
      txReq
    );
    if (!res.rowsAffected[0]) return null;
    return findPublicById(smtpConfigId, txReq);
  });
}

async function setEnabled(smtpConfigId, isEnabled) {
  const res = await executeQuery(SMTP_SQL.SET_ENABLED, [
    { name: 'SmtpConfigId', type: sql.Int, value: smtpConfigId },
    { name: 'IsEnabled', type: sql.Bit, value: isEnabled ? 1 : 0 },
  ]);
  if (!res.rowsAffected[0]) return null;
  return findPublicById(smtpConfigId);
}

async function updateTestResult(smtpConfigId, status, message) {
  await executeQuery(SMTP_SQL.UPDATE_TEST_RESULT, [
    { name: 'SmtpConfigId', type: sql.Int, value: smtpConfigId },
    { name: 'LastTestStatus', type: sql.NVarChar(20), value: status },
    { name: 'LastTestMessage', type: sql.NVarChar(1000), value: message ? String(message).slice(0, 1000) : null },
  ]);
  return findPublicById(smtpConfigId);
}

async function softDelete(smtpConfigId) {
  const res = await executeQuery(SMTP_SQL.SOFT_DELETE, [
    { name: 'SmtpConfigId', type: sql.Int, value: smtpConfigId },
  ]);
  return res.rowsAffected[0] > 0;
}

module.exports = {
  listConfigs,
  findPublicById,
  findInternalById,
  findActiveDefaultInternal,
  createConfig,
  updateConfig,
  setDefaultConfig,
  setEnabled,
  updateTestResult,
  softDelete,
};
