const nodemailer = require('nodemailer');
const smtpRepo = require('../repositories/smtp.repository');
const emailRepo = require('../repositories/email.repository');
const auditRepo = require('../repositories/audit.repository');
const { encryptSecret, decryptSecret } = require('../utils/crypto.util');
const { buildBrandedLayout } = require('../utils/emailTemplates.util');
const { BadRequestError, NotFoundError } = require('../utils/appError');
const { MODULE_CODES } = require('../config/constants');
const logger = require('../utils/logger');

let transportFactoryOverride = null;

function setTransportFactoryForTesting(factoryFn) {
  transportFactoryOverride = factoryFn;
}

function resetTransportFactoryForTesting() {
  transportFactoryOverride = null;
}

function createTransportFromConfig(internalConfig) {
  if (transportFactoryOverride) {
    return transportFactoryOverride(internalConfig);
  }
  const password = decryptSecret(internalConfig.PasswordEncrypted);
  return nodemailer.createTransport({
    host: internalConfig.Host,
    port: internalConfig.Port,
    secure: Boolean(internalConfig.Secure),
    requireTLS: internalConfig.EncryptionType === 'STARTTLS',
    auth: {
      user: internalConfig.Username,
      pass: password,
    },
  });
}

function normalizeSmtpInput(data) {
  const isGmail = data.provider === 'GMAIL';
  const cleanPassword = data.password
    ? (isGmail ? String(data.password).replace(/\s+/g, '') : String(data.password).trim())
    : null;

  return {
    configName: data.configName.trim(),
    provider: data.provider,
    host: isGmail ? 'smtp.gmail.com' : data.host.trim(),
    port: isGmail ? 587 : Number(data.port),
    encryptionType: isGmail ? 'STARTTLS' : data.encryptionType,
    secure: isGmail ? false : Boolean(data.secure),
    username: data.username.trim(),
    fromEmail: (data.fromEmail || data.username).trim(),
    fromName: (data.fromName || 'Multi-College ERP').trim(),
    isDefault: Boolean(data.isDefault),
    isEnabled: Boolean(data.isEnabled),
    cleanPassword,
  };
}

async function listConfigs() {
  return smtpRepo.listConfigs();
}

async function createConfig(data, actorUser) {
  const norm = normalizeSmtpInput(data);
  if (!norm.cleanPassword) {
    throw new BadRequestError('SMTP App Password is required for a new configuration');
  }
  const encrypted = encryptSecret(norm.cleanPassword);
  const created = await smtpRepo.createConfig(norm, encrypted, actorUser.userId);
  await auditRepo.logActivity({
    userId: actorUser.userId,
    moduleCode: MODULE_CODES.SUPER_ADMIN,
    actionType: 'CREATE_SMTP_CONFIG',
    entityType: 'SmtpConfigurations',
    entityId: created.SmtpConfigId,
    newValues: { configName: created.ConfigName, provider: created.Provider, host: created.Host, port: created.Port },
  });
  return created;
}

async function updateConfig(smtpConfigId, data, actorUser) {
  const existing = await smtpRepo.findInternalById(smtpConfigId);
  if (!existing) throw new NotFoundError('SMTP configuration not found');

  const norm = normalizeSmtpInput(data);
  if (!norm.cleanPassword && !existing.PasswordEncrypted) {
    throw new BadRequestError('Please enter your Google App Password before enabling this configuration');
  }
  const encrypted = norm.cleanPassword ? encryptSecret(norm.cleanPassword) : null;
  const updated = await smtpRepo.updateConfig(smtpConfigId, norm, encrypted);
  await auditRepo.logActivity({
    userId: actorUser.userId,
    moduleCode: MODULE_CODES.SUPER_ADMIN,
    actionType: 'UPDATE_SMTP_CONFIG',
    entityType: 'SmtpConfigurations',
    entityId: smtpConfigId,
    newValues: { configName: updated.ConfigName, provider: updated.Provider, username: updated.Username, isEnabled: updated.IsEnabled },
  });
  return updated;
}

async function setDefaultConfig(smtpConfigId, actorUser) {
  const updated = await smtpRepo.setDefaultConfig(smtpConfigId);
  if (!updated) throw new NotFoundError('SMTP configuration not found');
  await auditRepo.logActivity({
    userId: actorUser.userId,
    moduleCode: MODULE_CODES.SUPER_ADMIN,
    actionType: 'SET_DEFAULT_SMTP',
    entityType: 'SmtpConfigurations',
    entityId: smtpConfigId,
  });
  return updated;
}

async function toggleEnabled(smtpConfigId, isEnabled, actorUser) {
  const existing = await smtpRepo.findInternalById(smtpConfigId);
  if (!existing) throw new NotFoundError('SMTP configuration not found');
  if (isEnabled && (!existing.Username || !existing.PasswordEncrypted)) {
    throw new BadRequestError('Cannot enable SMTP configuration without valid username and encrypted App Password');
  }
  const updated = await smtpRepo.setEnabled(smtpConfigId, isEnabled);
  await auditRepo.logActivity({
    userId: actorUser.userId,
    moduleCode: MODULE_CODES.SUPER_ADMIN,
    actionType: isEnabled ? 'ENABLE_SMTP' : 'DISABLE_SMTP',
    entityType: 'SmtpConfigurations',
    entityId: smtpConfigId,
  });
  return updated;
}

async function deleteConfig(smtpConfigId) {
  const ok = await smtpRepo.softDelete(smtpConfigId);
  if (!ok) throw new NotFoundError('SMTP configuration not found');
}

async function testSmtpConnection(smtpConfigId) {
  const internal = await smtpRepo.findInternalById(smtpConfigId);
  if (!internal) throw new NotFoundError('SMTP configuration not found');
  if (!internal.Username || !internal.PasswordEncrypted) {
    throw new BadRequestError('SMTP credentials are not configured yet. Save Gmail address and App Password first.');
  }

  const transport = createTransportFromConfig(internal);
  try {
    await transport.verify();
    const msg = `SMTP connection verified successfully (${internal.Host}:${internal.Port} ${internal.EncryptionType})`;
    const updated = await smtpRepo.updateTestResult(smtpConfigId, 'SUCCESS', msg);
    logger.info(`SMTP verify SUCCESS for config [${internal.ConfigName}]`);
    return { success: true, message: msg, config: updated };
  } catch (err) {
    const updated = await smtpRepo.updateTestResult(smtpConfigId, 'FAILED', err.message);
    logger.warn(`SMTP verify FAILED for config [${internal.ConfigName}]: ${err.message}`);
    return { success: false, message: err.message, config: updated };
  }
}

async function sendTestEmail(smtpConfigId, recipientEmail, actorUser, customSubject = null) {
  const internal = await smtpRepo.findInternalById(smtpConfigId);
  if (!internal) throw new NotFoundError('SMTP configuration not found');
  if (!internal.Username || !internal.PasswordEncrypted) {
    throw new BadRequestError('SMTP credentials are not configured yet. Save Gmail address and App Password first.');
  }

  const subject = customSubject || 'Multi-College ERP - SMTP Test Email';
  const rendered = buildBrandedLayout({
    branding: {
      CollegeCode: 'ERP_DEMO',
      CollegeName: internal.FromName || 'Multi-College ERP',
      EmailBrandColor: '#1e3a8a',
      EmailFooterText: 'SMTP Verification Test Email — Multi-College ERP',
    },
    subject,
    heading: 'Gmail SMTP Delivery Verified',
    greeting: 'Hello Administrator,',
    paragraphs: [
      `This test email was explicitly triggered from the Super Admin SMTP Manager using configuration "${internal.ConfigName}".`,
    ],
    details: [
      ['Configuration', internal.ConfigName],
      ['Provider', internal.Provider],
      ['Host & Port', `${internal.Host}:${internal.Port} (${internal.EncryptionType})`],
      ['Sender', `${internal.FromName} <${internal.FromEmail}>`],
      ['Triggered By', actorUser.username],
      ['Timestamp (UTC)', new Date().toISOString()],
    ],
  });

  const logRow = await emailRepo.insertEmailLog({
    collegeId: null,
    userId: actorUser.userId,
    recipientEmail,
    subject: rendered.subject,
    templateCode: 'SMTP_TEST_EMAIL',
    status: 'QUEUED',
    maxAttempts: 1,
    metadata: { smtpConfigId, configName: internal.ConfigName },
  });

  const transport = createTransportFromConfig(internal);
  try {
    const info = await transport.sendMail({
      from: `"${String(internal.FromName || 'Multi-College ERP').replace(/"/g, '')}" <${internal.FromEmail || internal.Username}>`,
      to: recipientEmail,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    await emailRepo.updateEmailLogStatus(logRow.EmailLogId, {
      status: 'SENT',
      attemptCount: 1,
      messageId: info?.messageId || null,
      errorMessage: null,
    });

    const msg = `Test email delivered to ${recipientEmail} (MessageId: ${info?.messageId || 'accepted'})`;
    const updated = await smtpRepo.updateTestResult(smtpConfigId, 'SUCCESS', msg);
    logger.info(`SMTP test email SENT to ${recipientEmail} via [${internal.ConfigName}]`);
    return { success: true, message: msg, messageId: info?.messageId || null, emailLogId: logRow.EmailLogId, config: updated };
  } catch (err) {
    await emailRepo.updateEmailLogStatus(logRow.EmailLogId, {
      status: 'FAILED',
      attemptCount: 1,
      errorMessage: err.message,
    });
    const updated = await smtpRepo.updateTestResult(smtpConfigId, 'FAILED', err.message);
    logger.error(`SMTP test email FAILED to ${recipientEmail} via [${internal.ConfigName}]: ${err.message}`);
    return { success: false, message: err.message, emailLogId: logRow.EmailLogId, config: updated };
  }
}

module.exports = {
  listConfigs,
  createConfig,
  updateConfig,
  setDefaultConfig,
  toggleEnabled,
  deleteConfig,
  testSmtpConnection,
  sendTestEmail,
  createTransportFromConfig,
  setTransportFactoryForTesting,
  resetTransportFactoryForTesting,
};
