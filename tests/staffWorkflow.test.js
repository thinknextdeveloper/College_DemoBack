const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const nodemailer = require('nodemailer');
const app = require('../src/app');
const { verifyConnection, closePool, sql } = require('../src/database/pool');
const { executeQuery } = require('../src/database/queryExecutor');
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
  if (server) await new Promise((resolve) => server.close(resolve));
  await closePool();
});

test('Staff Account Creation, Credentials, Duplicate Guard, Password Reset, First Login & Isolation', async () => {
  const suffix = Date.now().toString().slice(-6);

  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: { username: 'superadmin', password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!' },
  });
  assert.equal(saLogin.status, 200);
  const saToken = saLogin.data.data.accessToken;

  // Create College A & College B
  const colA = `STA${suffix}`;
  const colB = `STB${suffix}`;
  const resA = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: { collegeCode: colA, name: `Staff College A ${suffix}`, adminUsername: `sta_${suffix}`, adminFullName: 'Admin A', adminPassword: 'Password@123' },
  });
  assert.equal(resA.status, 201);
  const collegeAId = resA.data.data.college.CollegeId;

  const resB = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: { collegeCode: colB, name: `Staff College B ${suffix}`, adminUsername: `stb_${suffix}`, adminFullName: 'Admin B', adminPassword: 'Password@123' },
  });
  assert.equal(resB.status, 201);

  const tokenA = (await api('/auth/login', { method: 'POST', body: { collegeCode: colA, username: `sta_${suffix}`, password: 'Password@123' } })).data.data.accessToken;
  const tokenB = (await api('/auth/login', { method: 'POST', body: { collegeCode: colB, username: `stb_${suffix}`, password: 'Password@123' } })).data.data.accessToken;

  // 1. Create Staff with auto-generated temporary password
  const staffEmail = `meera.${suffix}@example.com`;
  const createStaff = await api('/college/staff', {
    method: 'POST',
    token: tokenA,
    body: {
      fullName: 'Prof. Meera Verma',
      designation: 'Assistant Professor',
      qualification: 'M.Tech',
      email: staffEmail,
      phone: '9876543210',
      userType: 'STAFF',
    },
  });
  assert.equal(createStaff.status, 201);
  const { staff, credentials, emailDelivery } = createStaff.data.data;

  assert.equal(credentials.collegeCode, colA);
  assert.ok(credentials.username.startsWith(colA.toLowerCase()));
  assert.ok(credentials.temporaryPassword && credentials.temporaryPassword.length >= 10);
  assert.equal(credentials.mustChangePassword, true);
  assert.ok(emailDelivery && emailDelivery.status);
  assert.equal(staff.PasswordHash, undefined); // Never expose PasswordHash

  // Verify linked Staff & Users records in SQL Server (only bcrypt hash stored)
  const dbCheck = await executeQuery(
    `SELECT st.StaffId, st.CollegeId, u.UserId, u.Username, u.PasswordHash, u.MustChangePassword, u.UserType
     FROM dbo.Staff st
     INNER JOIN dbo.Users u ON u.UserId = st.UserId
     WHERE st.StaffId = @StaffId`,
    [{ name: 'StaffId', type: sql.Int, value: staff.StaffId }]
  );
  const row = dbCheck.recordset[0];
  assert.equal(row.CollegeId, collegeAId);
  assert.equal(row.Username, credentials.username);
  assert.equal(row.UserType, 'STAFF');
  assert.equal(Boolean(row.MustChangePassword), true);
  assert.ok(row.PasswordHash.startsWith('$2'));
  assert.notEqual(row.PasswordHash, credentials.temporaryPassword);

  // 2. Duplicate prevention (same email & same staffCode rejected with 409)
  const dupEmailRes = await api('/college/staff', {
    method: 'POST',
    token: tokenA,
    body: { fullName: 'Duplicate Email', email: staffEmail },
  });
  assert.equal(dupEmailRes.status, 409);

  const dupCodeRes = await api('/college/staff', {
    method: 'POST',
    token: tokenA,
    body: { fullName: 'Duplicate Code', staffCode: staff.StaffCode },
  });
  assert.equal(dupCodeRes.status, 409);

  // 3. Wrong password rejected
  const badLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colA, username: credentials.username, password: 'WrongPassword123' },
  });
  assert.equal(badLogin.status, 401);

  // 4. Staff login with temporary password succeeds
  const staffLogin1 = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colA, username: credentials.username, password: credentials.temporaryPassword },
  });
  assert.equal(staffLogin1.status, 200);
  assert.equal(staffLogin1.data.data.user.mustChangePassword, true);
  assert.equal(staffLogin1.data.data.user.collegeId, collegeAId);

  // 5. Cross-college isolation (College B cannot read or reset College A's staff)
  const crossRead = await api(`/college/staff/${staff.StaffId}`, { token: tokenB });
  assert.equal(crossRead.status, 404);

  const crossReset = await api(`/college/staff/${staff.StaffId}/reset-password`, {
    method: 'POST',
    token: tokenB,
    body: {},
  });
  assert.equal(crossReset.status, 404);

  // 6. College Admin resets Staff password -> old password fails, new temp password works, then Staff changes password
  const resetRes = await api(`/college/staff/${staff.StaffId}/reset-password`, {
    method: 'POST',
    token: tokenA,
    body: {},
  });
  assert.equal(resetRes.status, 200);
  const newTempPwd = resetRes.data.data.credentials.temporaryPassword;
  assert.ok(newTempPwd && newTempPwd !== credentials.temporaryPassword);

  const oldPwdLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colA, username: credentials.username, password: credentials.temporaryPassword },
  });
  assert.equal(oldPwdLogin.status, 401);

  const newTempLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colA, username: credentials.username, password: newTempPwd },
  });
  assert.equal(newTempLogin.status, 200);
  const staffToken = newTempLogin.data.data.accessToken;

  // Staff changes temporary password on first login
  const changePwdRes = await api('/auth/change-password', {
    method: 'POST',
    token: staffToken,
    body: { currentPassword: newTempPwd, newPassword: 'StaffNewSecure@2026' },
  });
  assert.equal(changePwdRes.status, 200);

  const finalLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colA, username: credentials.username, password: 'StaffNewSecure@2026' },
  });
  assert.equal(finalLogin.status, 200);
  assert.equal(finalLogin.data.data.user.mustChangePassword, false);
});
