const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const nodemailer = require('nodemailer');
const app = require('../src/app');
const { verifyConnection, closePool, sql } = require('../src/database/pool');
const { executeQuery } = require('../src/database/queryExecutor');
const { renderEmailTemplate } = require('../src/utils/emailTemplates.util');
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
  await verifyConnection();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

test.after(async () => {
  emailService.resetTransportForTesting();
  if (server) await new Promise((resolve) => server.close(resolve));
  await closePool();
});

test('1. All 12 reusable email templates render HTML + plain-text with college branding & XSS safety', () => {
  const branding = {
    CollegeCode: 'TESTCLG',
    CollegeName: 'Apex Institute of Technology',
    EmailBrandColor: '#0f766e',
    EmailFooterText: 'Apex Campus Official Notice',
  };

  const samples = [
    ['REGISTRATION_CONFIRMATION', { registrationNo: 'REG-1', studentName: '<Aarav>', courseName: 'BCA', sessionName: '2026-27' }],
    ['ADMISSION_CONFIRMATION', { admissionNo: 'ADM-1', rollNo: 'BCA-01', studentName: 'Aarav', courseName: 'BCA', className: 'Sem 1', admissionDate: '2026-12-17' }],
    ['STUDENT_ACCOUNT_CREDENTIALS', { studentName: 'Aarav', username: 'testclg.adm-1', temporaryPassword: 'Pwd@123', admissionNo: 'ADM-1' }],
    ['PASSWORD_RESET', { username: 'user1', fullName: 'User One', temporaryPassword: 'Tmp@999' }],
    ['ATTENDANCE_ALERT', { studentName: 'Aarav', rollNo: 'BCA-01', percentage: 62.5, presentCount: 15, totalClasses: 24, threshold: 75 }],
    ['ASSIGNMENT_NOTIFICATION', { action: 'CREATED', studentName: 'Aarav', title: 'SQL Lab', subjectName: 'DBMS', dueDate: '2026-12-25', maxMarks: 20 }],
    ['EXAM_SCHEDULE', { recipientName: 'Aarav', examName: 'Mid Term', examType: 'INTERNAL', subjectName: 'DBMS', examDate: '2026-12-20', maxMarks: 100, passingMarks: 40 }],
    ['EXAM_RESULT', { studentName: 'Aarav', examName: 'Mid Term', subjectName: 'DBMS', marksObtained: 88, maxMarks: 100, grade: 'A', isAbsent: false }],
    ['LEAVE_STATUS', { applicantName: 'Aarav', fromDate: '2026-12-18', toDate: '2026-12-19', approvalStatus: 'APPROVED', reviewRemarks: 'Approved' }],
    ['COLLEGE_ANNOUNCEMENT', { title: 'Winter Convocation', content: 'Starts at 10 AM', targetAudience: 'ALL', publishDate: '2026-12-17' }],
    ['STAFF_NOTIFICATION', { staffName: 'Prof. Verma', subject: 'Faculty Meeting', heading: 'Meeting', paragraphs: ['Room 101 at 3 PM'] }],
    ['ADMIN_NOTIFICATION', { adminName: 'Admin', subject: 'Admin Alert', heading: 'Account Ready', paragraphs: ['Configured'] }],
  ];

  for (const [code, data] of samples) {
    const rendered = renderEmailTemplate(code, data, branding);
    assert.ok(rendered.subject.length > 3);
    assert.ok(rendered.html.includes('Apex Institute of Technology'));
    assert.ok(rendered.html.includes('#0f766e'));
    assert.ok(rendered.html.includes('Apex Campus Official Notice'));
    assert.ok(rendered.text.includes('Apex Institute of Technology'));
  }

  const xssCheck = renderEmailTemplate('REGISTRATION_CONFIRMATION', samples[0][1], branding);
  assert.ok(xssCheck.html.includes('&lt;Aarav&gt;'));
  assert.ok(!xssCheck.html.includes('<Aarav>'));
});

test('2. Async non-blocking queue, transient SMTP retry recovery, failure logging, and college-wise branding via Mock SMTP', async () => {
  const suffix = Date.now().toString().slice(-6);
  const sentMessages = [];

  // Mock transport with simulated SMTP latency (150ms) and transient failures
  let flakyCount = 0;
  const flakyTransport = {
    sendMail: async (mailOptions) => {
      await new Promise((r) => setTimeout(r, 150));
      flakyCount += 1;
      if (flakyCount <= 2) {
        throw new Error('ETIMEDOUT: Temporary SMTP gateway timeout');
      }
      const msgId = `<mock-${Date.now()}@mock.local>`;
      sentMessages.push({ ...mailOptions, messageId: msgId });
      return { messageId: msgId };
    },
  };

  emailService.setTransportForTesting(flakyTransport);

  // Measure async queue call latency (must not wait 150ms*3 for retries)
  const start = Date.now();
  const queued = await emailService.sendBrandedEmailAsync({
    to: `retry.${suffix}@example.com`,
    templateCode: 'PASSWORD_RESET',
    templateData: { username: `u_${suffix}`, fullName: 'Retry Test', temporaryPassword: 'Temp@123' },
    maxAttempts: 3,
    retryDelayMs: 50,
  });
  const elapsed = Date.now() - start;

  assert.equal(queued.queued, true);
  assert.equal(queued.status, 'QUEUED');
  assert.ok(elapsed < 120, `Expected async queuing < 120ms, took ${elapsed}ms`);

  await emailService.flushPendingEmailTasks();

  const logRes = await executeQuery(
    'SELECT * FROM dbo.EmailLogs WHERE EmailLogId = @Id',
    [{ name: 'Id', type: sql.BigInt, value: queued.emailLogId }]
  );
  const row = logRes.recordset[0];
  assert.equal(row.Status, 'SENT');
  assert.equal(row.AttemptCount, 3);
  assert.ok(row.SentAt);
  assert.equal(sentMessages.length, 1);

  // Permanent failure transport -> logs FAILED with ErrorMessage
  emailService.setTransportForTesting({
    sendMail: async () => {
      throw new Error('550 Mailbox unavailable');
    },
  });

  const failedJob = await emailService.sendBrandedEmailAsync({
    to: `fail.${suffix}@example.com`,
    templateCode: 'ADMIN_NOTIFICATION',
    templateData: { adminName: 'Admin', message: 'Test' },
    maxAttempts: 2,
    retryDelayMs: 50,
  });
  await emailService.flushPendingEmailTasks();

  const failLogRes = await executeQuery(
    'SELECT * FROM dbo.EmailLogs WHERE EmailLogId = @Id',
    [{ name: 'Id', type: sql.BigInt, value: failedJob.emailLogId }]
  );
  assert.equal(failLogRes.recordset[0].Status, 'FAILED');
  assert.equal(failLogRes.recordset[0].AttemptCount, 2);
  assert.ok(failLogRes.recordset[0].ErrorMessage.includes('550 Mailbox unavailable'));

  // 3. End-to-End ERP triggers with Nodemailer jsonTransport (no real email sent)
  const capturedJson = [];
  const jsonTransport = nodemailer.createTransport({ jsonTransport: true });
  const origSendMail = jsonTransport.sendMail.bind(jsonTransport);
  emailService.setTransportForTesting({
    sendMail: async (opts) => {
      const info = await origSendMail(opts);
      capturedJson.push(JSON.parse(info.message));
      return info;
    },
  });

  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: { username: 'superadmin', password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!' },
  });
  const saToken = saLogin.data.data.accessToken;

  const colCode = `MAIL${suffix}`;
  const colRes = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: colCode,
      name: `Mail Test College ${suffix}`,
      adminUsername: `mailadmin_${suffix}`,
      adminFullName: 'Mail Admin',
      adminEmail: `admin.${suffix}@example.com`,
      adminPassword: 'Password@123',
    },
  });
  assert.equal(colRes.status, 201);

  const adminLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colCode, username: `mailadmin_${suffix}`, password: 'Password@123' },
  });
  const token = adminLogin.data.data.accessToken;

  // Configure separate college-wise email branding & verify no SMTP secrets exposed
  const updSettings = await api('/college/settings', {
    method: 'PUT',
    token,
    body: {
      emailSenderName: 'Mail College Admissions',
      emailFromAddress: 'admissions@mailcollege.edu',
      emailReplyTo: 'helpdesk@mailcollege.edu',
      emailBrandColor: '#047857',
      emailFooterText: 'Mail College Official Communication',
    },
  });
  assert.equal(updSettings.status, 200);

  const settingsRead = await api('/college/settings', { token });
  const serialized = JSON.stringify(settingsRead.data);
  assert.ok(!serialized.includes('SMTP_PASS') && !serialized.includes('SMTP_USER'));

  // Setup Session, Course, Class -> Registration -> Admission Approval -> Notice
  const ses = await api('/college/academic/sessions', {
    method: 'POST',
    token,
    body: { sessionName: `2026-27-${suffix}`, startDate: '2026-06-01', endDate: '2027-05-31', isCurrent: true },
  });
  const crs = await api('/college/academic/courses', {
    method: 'POST',
    token,
    body: { courseCode: 'BSC', courseName: 'B.Sc Computer Science' },
  });
  const reg = await api('/college/registrations', {
    method: 'POST',
    token,
    body: {
      studentName: 'Priya Nair',
      mobileNumber: `99887${suffix}`,
      email: `priya.${suffix}@example.com`,
      courseId: crs.data.data.CourseId,
      sessionId: ses.data.data.SessionId,
    },
  });
  assert.equal(reg.status, 201);

  const adm = await api('/college/admissions', {
    method: 'POST',
    token,
    body: {
      registrationId: reg.data.data.RegistrationId,
      courseId: crs.data.data.CourseId,
      sessionId: ses.data.data.SessionId,
    },
  });
  const admDec = await api(`/college/admissions/${adm.data.data.AdmissionId}/decision`, {
    method: 'PATCH',
    token,
    body: { approvalStatus: 'APPROVED' },
  });
  assert.equal(admDec.status, 200);

  const notice = await api('/college/communication/notices', {
    method: 'POST',
    token,
    body: { title: 'Orientation Day', content: 'Welcome all new students', targetAudience: 'ALL' },
  });
  assert.equal(notice.status, 201);

  await emailService.flushPendingEmailTasks();

  // Check EmailLogs via college API & captured mock SMTP payloads
  const logsRes = await api('/college/communication/email-logs', { token });
  assert.equal(logsRes.status, 200);
  const templatesSent = new Set(logsRes.data.data.map((l) => l.TemplateCode));
  assert.ok(templatesSent.has('REGISTRATION_CONFIRMATION'));
  assert.ok(templatesSent.has('ADMISSION_CONFIRMATION'));
  assert.ok(templatesSent.has('STUDENT_ACCOUNT_CREDENTIALS'));
  assert.ok(templatesSent.has('COLLEGE_ANNOUNCEMENT'));

  const brandedMsg = capturedJson.find((m) => m.subject.includes('Admission Confirmed'));
  assert.ok(brandedMsg);
  assert.equal(brandedMsg.from.address, 'admissions@mailcollege.edu');
  assert.equal(brandedMsg.from.name, 'Mail College Admissions');
  assert.ok(brandedMsg.html.includes('#047857'));
  assert.ok(brandedMsg.text.includes('Mail College Official Communication'));
});
