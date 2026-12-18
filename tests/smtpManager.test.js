const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const nodemailer = require('nodemailer');
const app = require('../src/app');
const { verifyConnection, closePool, sql } = require('../src/database/pool');
const { executeQuery } = require('../src/database/queryExecutor');
const { encryptSecret, decryptSecret } = require('../src/utils/crypto.util');
const smtpManagerService = require('../src/services/smtpManager.service');
const emailService = require('../src/services/email.service');

let server;
let baseUrl;

async function api(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test.before(async () => {
  emailService.setTransportForTesting(nodemailer.createTransport({ jsonTransport: true }));
  await verifyConnection();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

test.after(async () => {
  await emailService.flushPendingEmailTasks();
  emailService.resetTransportForTesting();
  smtpManagerService.resetTransportFactoryForTesting();
  if (server) await new Promise((resolve) => server.close(resolve));
  await closePool();
});

test('1. AES-256-GCM encryption/decryption & tamper rejection', () => {
  const sampleSecret = 'abcd efgh ijkl mnop';
  const enc1 = encryptSecret(sampleSecret);
  const enc2 = encryptSecret(sampleSecret);

  assert.notEqual(enc1, sampleSecret);
  assert.notEqual(enc1, enc2); // unique random IV per call
  assert.equal(enc1.split(':').length, 3);
  assert.equal(decryptSecret(enc1), sampleSecret);

  // Tampering with ciphertext must fail GCM auth tag check
  const parts = enc1.split(':');
  const tamperedCipher = (parts[2][0] === 'a' ? 'b' : 'a') + parts[2].slice(1);
  assert.throws(() => decryptSecret(`${parts[0]}:${parts[1]}:${tamperedCipher}`));
});

test('2. SMTP Manager CRUD, Super Admin RBAC, encrypted storage & Mock Gmail test flow', async () => {
  const suffix = Date.now().toString().slice(-6);

  // Super Admin login
  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: { username: 'superadmin', password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!' },
  });
  assert.equal(saLogin.status, 200);
  const saToken = saLogin.data.data.accessToken;

  // Create a College Admin to verify non-SuperAdmin is strictly blocked
  const colCode = `SM${suffix}`;
  const colRes = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: colCode,
      name: `SMTP Auth Test College ${suffix}`,
      adminUsername: `smadmin_${suffix}`,
      adminFullName: 'SM Admin',
      adminPassword: 'Password@123',
    },
  });
  assert.equal(colRes.status, 201);

  const caLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colCode, username: `smadmin_${suffix}`, password: 'Password@123' },
  });
  const caToken = caLogin.data.data.accessToken;

  // Super Admin authorization check
  const deniedList = await api('/super-admin/smtp-configs', { token: caToken });
  assert.equal(deniedList.status, 403);

  const deniedCreate = await api('/super-admin/smtp-configs', {
    method: 'POST',
    token: caToken,
    body: { configName: 'hack', username: 'x@gmail.com', password: 'secret' },
  });
  assert.equal(deniedCreate.status, 403);

  // Verify pre-seeded erp_demo draft exists with Gmail defaults & no invented credentials
  const listInit = await api('/super-admin/smtp-configs', { token: saToken });
  assert.equal(listInit.status, 200);
  const erpDemoDraft = listInit.data.data.find((c) => c.ConfigName === 'erp_demo');
  assert.ok(erpDemoDraft);
  assert.equal(erpDemoDraft.Host, 'smtp.gmail.com');
  assert.equal(erpDemoDraft.Port, 587);
  assert.equal(erpDemoDraft.EncryptionType, 'STARTTLS');
  assert.equal(Boolean(erpDemoDraft.Secure), false);

  // Create a test Gmail SMTP config (keep isDefault: false so erp_demo remains default)
  const testAppPassword = 'mock abcd efgh ijkl';
  const createRes = await api('/super-admin/smtp-configs', {
    method: 'POST',
    token: saToken,
    body: {
      configName: `test_gmail_${suffix}`,
      provider: 'GMAIL',
      host: 'smtp.gmail.com',
      port: 587,
      encryptionType: 'STARTTLS',
      secure: false,
      username: `noreply.${suffix}@gmail.com`,
      password: testAppPassword,
      fromEmail: `noreply.${suffix}@gmail.com`,
      fromName: 'Multi-College ERP',
      isDefault: false,
      isEnabled: true,
    },
  });
  assert.equal(createRes.status, 201);
  const createdCfg = createRes.data.data;
  const serializedResp = JSON.stringify(createRes.data);
  assert.ok(!serializedResp.includes('mockabcd'));
  assert.ok(!serializedResp.includes('PasswordEncrypted'));
  assert.equal(createdCfg.HasPassword, true);

  // Verify database actually stores AES-256-GCM encrypted password (spaces stripped)
  const dbRowRes = await executeQuery(
    'SELECT PasswordEncrypted FROM dbo.SmtpConfigurations WHERE SmtpConfigId = @Id',
    [{ name: 'Id', type: sql.Int, value: createdCfg.SmtpConfigId }]
  );
  const dbEnc = dbRowRes.recordset[0].PasswordEncrypted;
  assert.ok(dbEnc && dbEnc.split(':').length === 3);
  assert.equal(decryptSecret(dbEnc), 'mockabcdefghijkl');

  // Require explicit confirmSend: true for send-test
  const unconfirmed = await api(`/super-admin/smtp-configs/${createdCfg.SmtpConfigId}/send-test`, {
    method: 'POST',
    token: saToken,
    body: { recipientEmail: 'qa@example.com', confirmSend: false },
  });
  assert.equal(unconfirmed.status, 400);

  // Inject mock Nodemailer jsonTransport for connection verify & send-test (NO real emails sent)
  const jsonTransport = nodemailer.createTransport({ jsonTransport: true });
  smtpManagerService.setTransportFactoryForTesting(() => ({
    verify: async () => true,
    sendMail: (opts) => jsonTransport.sendMail(opts),
  }));

  const verifyRes = await api(`/super-admin/smtp-configs/${createdCfg.SmtpConfigId}/test-connection`, {
    method: 'POST',
    token: saToken,
  });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.data.data.success, true);
  assert.equal(verifyRes.data.data.config.LastTestStatus, 'SUCCESS');

  const sendTestRes = await api(`/super-admin/smtp-configs/${createdCfg.SmtpConfigId}/send-test`, {
    method: 'POST',
    token: saToken,
    body: { recipientEmail: 'qa@example.com', confirmSend: true },
  });
  assert.equal(sendTestRes.status, 200);
  assert.equal(sendTestRes.data.data.success, true);
  const logId = sendTestRes.data.data.emailLogId;

  const emailLogRow = await executeQuery('SELECT * FROM dbo.EmailLogs WHERE EmailLogId = @Id', [
    { name: 'Id', type: sql.BigInt, value: logId },
  ]);
  assert.equal(emailLogRow.recordset[0].Status, 'SENT');
  assert.equal(emailLogRow.recordset[0].RecipientEmail, 'qa@example.com');
  assert.equal(emailLogRow.recordset[0].Subject, 'Multi-College ERP - SMTP Test Email');
  assert.equal(emailLogRow.recordset[0].TemplateCode, 'SMTP_TEST_EMAIL');

  // Test failed SMTP connection / delivery logging
  smtpManagerService.setTransportFactoryForTesting(() => ({
    verify: async () => { throw new Error('535-5.7.8 Username and Password not accepted'); },
    sendMail: async () => { throw new Error('535-5.7.8 Username and Password not accepted'); },
  }));

  const failVerify = await api(`/super-admin/smtp-configs/${createdCfg.SmtpConfigId}/test-connection`, {
    method: 'POST',
    token: saToken,
  });
  assert.equal(failVerify.status, 400);
  assert.equal(failVerify.data.data.config.LastTestStatus, 'FAILED');

  // Clean up test SMTP config row
  const delRes = await api(`/super-admin/smtp-configs/${createdCfg.SmtpConfigId}`, {
    method: 'DELETE',
    token: saToken,
  });
  assert.equal(delRes.status, 200);
});
