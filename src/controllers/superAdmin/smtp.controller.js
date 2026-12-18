const asyncHandler = require('../../utils/asyncHandler');
const smtpService = require('../../services/smtpManager.service');
const { sendSuccess, sendCreated } = require('../../utils/apiResponse');

const listConfigs = asyncHandler(async (_req, res) => {
  const rows = await smtpService.listConfigs();
  return sendSuccess(res, { data: rows });
});

const createConfig = asyncHandler(async (req, res) => {
  const created = await smtpService.createConfig(req.body, req.user);
  return sendCreated(res, created, 'SMTP configuration saved securely');
});

const updateConfig = asyncHandler(async (req, res) => {
  const updated = await smtpService.updateConfig(parseInt(req.params.id, 10), req.body, req.user);
  return sendSuccess(res, { data: updated, message: 'SMTP configuration updated securely' });
});

const setDefaultConfig = asyncHandler(async (req, res) => {
  const updated = await smtpService.setDefaultConfig(parseInt(req.params.id, 10), req.user);
  return sendSuccess(res, { data: updated, message: 'Default SMTP configuration updated' });
});

const toggleEnabled = asyncHandler(async (req, res) => {
  const updated = await smtpService.toggleEnabled(parseInt(req.params.id, 10), Boolean(req.body.isEnabled), req.user);
  return sendSuccess(res, { data: updated, message: `SMTP configuration ${req.body.isEnabled ? 'enabled' : 'disabled'}` });
});

const deleteConfig = asyncHandler(async (req, res) => {
  await smtpService.deleteConfig(parseInt(req.params.id, 10));
  return sendSuccess(res, { message: 'SMTP configuration deleted' });
});

const testConnection = asyncHandler(async (req, res) => {
  const result = await smtpService.testSmtpConnection(parseInt(req.params.id, 10));
  return sendSuccess(res, {
    statusCode: result.success ? 200 : 400,
    data: result,
    message: result.message,
  });
});

const sendTestEmail = asyncHandler(async (req, res) => {
  const result = await smtpService.sendTestEmail(
    parseInt(req.params.id, 10),
    req.body.recipientEmail,
    req.user,
    req.body.subject || null
  );
  return sendSuccess(res, {
    statusCode: result.success ? 200 : 400,
    data: result,
    message: result.message,
  });
});

module.exports = {
  listConfigs,
  createConfig,
  updateConfig,
  setDefaultConfig,
  toggleEnabled,
  deleteConfig,
  testConnection,
  sendTestEmail,
};
