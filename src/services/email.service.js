const nodemailer = require('nodemailer');
const env = require('../config/env');
const logger = require('../utils/logger');
const emailRepo = require('../repositories/email.repository');
const smtpRepo = require('../repositories/smtp.repository');
const { createTransportFromConfig } = require('./smtpManager.service');
const { renderEmailTemplate } = require('../utils/emailTemplates.util');

let customTransportOverride = null;
let defaultSmtpTransport = null;
const pendingTasks = new Set();

async function resolveActiveTransport() {
  if (customTransportOverride) {
    return { transport: customTransportOverride, dbConfig: null };
  }

  const dbConfig = await smtpRepo.findActiveDefaultInternal();
  if (dbConfig) {
    return { transport: createTransportFromConfig(dbConfig), dbConfig };
  }

  if (!env.SMTP_HOST) {
    return { transport: null, dbConfig: null };
  }

  if (!defaultSmtpTransport) {
    defaultSmtpTransport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
  }
  return { transport: defaultSmtpTransport, dbConfig: null };
}

/**
 * Inject a mock/test Nodemailer transport (used exclusively in automated tests).
 */
function setTransportForTesting(transport) {
  customTransportOverride = transport;
}

function resetTransportForTesting() {
  customTransportOverride = null;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildSenderAddress(branding, dbConfig = null) {
  const senderName = branding?.EmailSenderName || branding?.CollegeName || dbConfig?.FromName || 'Multi-College ERP';
  const fromEmail = branding?.EmailFromAddress || dbConfig?.FromEmail || dbConfig?.Username || extractEmail(env.SMTP_FROM) || 'noreply@example.com';
  return `"${senderName.replace(/"/g, '')}" <${fromEmail}>`;
}

function extractEmail(fromString) {
  const match = String(fromString || '').match(/<([^>]+)>/);
  return match ? match[1] : String(fromString || '').trim();
}

async function deliverWithRetries({
  emailLogId,
  transport,
  mailOptions,
  maxAttempts,
  retryDelayMs,
  templateCode,
  recipientEmail,
}) {
  let attempt = 0;
  let lastError = null;

  while (attempt < maxAttempts) {
    attempt += 1;
    try {
      const info = await transport.sendMail(mailOptions);
      await emailRepo.updateEmailLogStatus(emailLogId, {
        status: 'SENT',
        attemptCount: attempt,
        messageId: info?.messageId || null,
        errorMessage: null,
      });
      logger.info(`Email SENT [${templateCode}] to ${recipientEmail} (attempt ${attempt}/${maxAttempts})`);
      return { status: 'SENT', attemptCount: attempt, messageId: info?.messageId || null };
    } catch (err) {
      lastError = err;
      const isLast = attempt >= maxAttempts;
      await emailRepo.updateEmailLogStatus(emailLogId, {
        status: isLast ? 'FAILED' : 'RETRYING',
        attemptCount: attempt,
        errorMessage: err.message,
      });
      logger.warn(`Email attempt ${attempt}/${maxAttempts} failed [${templateCode}] to ${recipientEmail}: ${err.message}`);
      if (!isLast) {
        await delay(retryDelayMs * attempt);
      }
    }
  }

  logger.error(`Email permanently FAILED [${templateCode}] to ${recipientEmail}: ${lastError?.message}`);
  return { status: 'FAILED', attemptCount: attempt, error: lastError?.message };
}

/**
 * Queue and send a college-branded HTML + plain-text email asynchronously without blocking ERP API requests.
 */
async function sendBrandedEmailAsync({
  collegeId = null,
  userId = null,
  to,
  templateCode,
  templateData = {},
  maxAttempts = env.EMAIL_RETRY_MAX,
  retryDelayMs = env.EMAIL_RETRY_DELAY_MS,
}) {
  if (!to || !String(to).includes('@')) {
    return null;
  }

  const branding = collegeId ? await emailRepo.getCollegeBranding(collegeId) : null;
  const rendered = renderEmailTemplate(templateCode, templateData, branding);
  const { transport, dbConfig } = await resolveActiveTransport();

  if (!env.EMAIL_ENABLED || !transport) {
    const skippedLog = await emailRepo.insertEmailLog({
      collegeId,
      userId,
      recipientEmail: to,
      subject: rendered.subject,
      templateCode,
      status: 'SKIPPED',
      maxAttempts,
      metadata: { reason: !env.EMAIL_ENABLED ? 'EMAIL_DISABLED' : 'SMTP_NOT_CONFIGURED' },
    });
    return { queued: false, status: 'SKIPPED', emailLogId: skippedLog.EmailLogId };
  }

  const logRow = await emailRepo.insertEmailLog({
    collegeId,
    userId,
    recipientEmail: to,
    subject: rendered.subject,
    templateCode,
    status: 'QUEUED',
    maxAttempts,
    metadata: { collegeCode: branding?.CollegeCode || null, smtpConfigId: dbConfig?.SmtpConfigId || null },
  });

  const mailOptions = {
    from: buildSenderAddress(branding, dbConfig),
    replyTo: branding?.EmailReplyTo || branding?.CollegeEmail || dbConfig?.FromEmail || undefined,
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  };

  // Dispatch asynchronously on next tick so ERP operation returns immediately
  const taskPromise = new Promise((resolve) => {
    setImmediate(async () => {
      try {
        await deliverWithRetries({
          emailLogId: logRow.EmailLogId,
          transport,
          mailOptions,
          maxAttempts,
          retryDelayMs,
          templateCode,
          recipientEmail: to,
        });
      } catch (unexpectedErr) {
        logger.error('Unexpected email worker error:', unexpectedErr);
      } finally {
        resolve();
      }
    });
  });

  pendingTasks.add(taskPromise);
  taskPromise.finally(() => pendingTasks.delete(taskPromise));

  return { queued: true, status: 'QUEUED', emailLogId: logRow.EmailLogId };
}

/**
 * Await all currently queued async email jobs (useful in graceful shutdown & tests).
 */
async function flushPendingEmailTasks() {
  if (!pendingTasks.size) return;
  await Promise.allSettled(Array.from(pendingTasks));
}

module.exports = {
  sendBrandedEmailAsync,
  setTransportForTesting,
  resetTransportForTesting,
  flushPendingEmailTasks,
};
