const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const app = require('../src/app');
const { sql, executeQuery } = require('../src/database/queryExecutor');
const { verifyConnection, closePool } = require('../src/database/pool');
const emailService = require('../src/services/email.service');

let server;
let baseUrl;
const sentEmails = [];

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

function assertStrongTempPassword(pwd) {
  assert.equal(typeof pwd, 'string');
  assert.ok(pwd.length >= 12, `Expected length >= 12, got ${pwd.length}`);
  assert.ok(/[A-Z]/.test(pwd), 'Expected uppercase character');
  assert.ok(/[a-z]/.test(pwd), 'Expected lowercase character');
  assert.ok(/[0-9]/.test(pwd), 'Expected digit');
  assert.ok(/[!@#$%&*]/.test(pwd), 'Expected special character');
}

test.before(async () => {
  sentEmails.length = 0;
  const mockTransport = nodemailer.createTransport({ jsonTransport: true });
  const origSendMail = mockTransport.sendMail.bind(mockTransport);
  mockTransport.sendMail = async (opts) => {
    sentEmails.push({ to: opts.to, subject: opts.subject });
    return origSendMail(opts);
  };
  emailService.setTransportForTesting(mockTransport);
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

test('Phase 1: Atomic College + Admin Onboarding, Temp Password, Admin Lifecycle & SUPER_ADMIN Module Exclusion', async () => {
  const suffix = Date.now().toString().slice(-6);
  const codeA = `P1A${suffix}`;
  const codeB = `P1B${suffix}`;
  const rollbackCode = `P1R${suffix}`;
  const admin1User = `p1admin1_${suffix}`;
  const admin2User = `p1admin2_${suffix}`;
  const admin3User = `p1admin3_${suffix}`;

  // 1. Super Admin login with loginType
  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: {
      collegeCode: null,
      username: 'superadmin',
      password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!',
      loginType: 'SUPER_ADMIN',
    },
  });
  assert.equal(saLogin.status, 200);
  const saToken = saLogin.data.data.accessToken;

  // 2. Create College A + Initial College Admin (auto-generated temp password)
  const createA = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: codeA,
      name: `Phase 1 College A ${suffix}`,
      shortName: 'P1CA',
      email: `info@${codeA.toLowerCase()}.edu`,
      phone: '9876543210',
      website: `https://${codeA.toLowerCase()}.edu`,
      address: '101 Campus Road',
      city: 'Pune',
      state: 'Maharashtra',
      country: 'India',
      status: 'ACTIVE',
      adminFullName: 'Initial Admin One',
      adminUsername: admin1User,
      adminEmail: `admin1@${codeA.toLowerCase()}.edu`,
      adminPhone: '9000000001',
    },
  });
  assert.equal(createA.status, 201, `Create College A failed: ${JSON.stringify(createA.data)}`);
  const collegeAId = createA.data.data.college.CollegeId;
  const admin1 = createA.data.data.adminAccount;
  assert.ok(admin1.UserId);
  assertStrongTempPassword(admin1.temporaryPassword);
  assert.equal(Boolean(admin1.MustChangePassword), true);

  // Verify DB stores bcrypt hash and MustChangePassword = 1 (never plaintext)
  const dbAdmin1 = await executeQuery(
    `SELECT UserId, PasswordHash, MustChangePassword, UserType, CollegeId FROM dbo.Users WHERE UserId = @Id`,
    [{ name: 'Id', type: sql.Int, value: admin1.UserId }]
  );
  assert.equal(dbAdmin1.recordset.length, 1);
  assert.equal(dbAdmin1.recordset[0].CollegeId, collegeAId);
  assert.equal(dbAdmin1.recordset[0].UserType, 'COLLEGE_ADMIN');
  assert.equal(Boolean(dbAdmin1.recordset[0].MustChangePassword), true);
  assert.notEqual(dbAdmin1.recordset[0].PasswordHash, admin1.temporaryPassword);
  assert.equal(await bcrypt.compare(admin1.temporaryPassword, dbAdmin1.recordset[0].PasswordHash), true);

  // 3. Transaction rollback: duplicate adminUsername must NOT leave an orphan college row
  const badCreate = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: rollbackCode,
      name: `Rollback Test ${suffix}`,
      adminFullName: 'Dup Admin',
      adminUsername: admin1User,
      adminEmail: `dup@${rollbackCode.toLowerCase()}.edu`,
    },
  });
  assert.equal(badCreate.status, 409);
  const orphanCheck = await executeQuery(
    `SELECT COUNT(*) AS Cnt FROM dbo.Colleges WHERE CollegeCode = @Code`,
    [{ name: 'Code', type: sql.NVarChar(30), value: rollbackCode }]
  );
  assert.equal(orphanCheck.recordset[0].Cnt, 0, 'Transaction did not roll back orphan college!');

  // 4. First login forces MustChangePassword = true; changing password clears it
  const admin1Login = await api('/auth/login', {
    method: 'POST',
    body: {
      collegeCode: codeA,
      username: admin1User,
      password: admin1.temporaryPassword,
      loginType: 'COLLEGE_ADMIN',
    },
  });
  assert.equal(admin1Login.status, 200);
  assert.equal(admin1Login.data.data.user.mustChangePassword, true);
  assert.equal(admin1Login.data.data.user.enabledModules.includes('SUPER_ADMIN'), false);
  const admin1Token = admin1Login.data.data.accessToken;
  const admin1Refresh = admin1Login.data.data.refreshToken;

  const changePwd = await api('/auth/change-password', {
    method: 'POST',
    token: admin1Token,
    body: {
      currentPassword: admin1.temporaryPassword,
      newPassword: 'ChangedAdmin@2026!',
    },
  });
  assert.equal(changePwd.status, 200);

  const admin1ReLogin = await api('/auth/login', {
    method: 'POST',
    body: {
      collegeCode: codeA,
      username: admin1User,
      password: 'ChangedAdmin@2026!',
      loginType: 'COLLEGE_ADMIN',
    },
  });
  assert.equal(admin1ReLogin.status, 200);
  assert.equal(admin1ReLogin.data.data.user.mustChangePassword, false);

  // 5. Module Control excludes SUPER_ADMIN and blocks toggling it
  const modList = await api(`/super-admin/colleges/${collegeAId}/modules`, { token: saToken });
  assert.equal(modList.status, 200);
  assert.equal(modList.data.data.some((m) => m.ModuleCode === 'SUPER_ADMIN'), false);

  const modDeny = await api(`/super-admin/colleges/${collegeAId}/modules`, {
    method: 'PUT',
    token: saToken,
    body: { modules: [{ moduleCode: 'SUPER_ADMIN', isEnabled: false }] },
  });
  assert.equal(modDeny.status, 400);

  // Super Admin retains global access; College Admin is blocked from Super Admin APIs
  const saDash = await api('/super-admin/dashboard', { token: saToken });
  assert.equal(saDash.status, 200);
  const caDenied = await api(`/super-admin/colleges/${collegeAId}/admins`, { token: admin1Token });
  assert.equal(caDenied.status, 403);

  // 6. Update college details
  const updateCol = await api(`/super-admin/colleges/${collegeAId}`, {
    method: 'PUT',
    token: saToken,
    body: {
      name: `Phase 1 College A Updated ${suffix}`,
      shortName: 'P1AU',
      email: `updated@${codeA.toLowerCase()}.edu`,
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      status: 'ACTIVE',
    },
  });
  assert.equal(updateCol.status, 200);
  assert.equal(updateCol.data.data.City, 'Mumbai');

  // 7. Create second College Admin, Edit details, Reset password, Deactivate (revokes sessions)
  const createAdmin2 = await api(`/super-admin/colleges/${collegeAId}/admins`, {
    method: 'POST',
    token: saToken,
    body: {
      fullName: 'Second Admin',
      username: admin2User,
      email: `admin2@${codeA.toLowerCase()}.edu`,
      phone: '9000000002',
    },
  });
  assert.equal(createAdmin2.status, 201);
  const admin2 = createAdmin2.data.data;
  assertStrongTempPassword(admin2.temporaryPassword);
  assert.equal(admin2.mustChangePassword, true);

  const editAdmin2 = await api(`/super-admin/colleges/${collegeAId}/admins/${admin2.UserId}`, {
    method: 'PUT',
    token: saToken,
    body: {
      fullName: 'Second Admin Edited',
      username: admin2User,
      email: `admin2.edited@${codeA.toLowerCase()}.edu`,
      phone: '9000000099',
    },
  });
  assert.equal(editAdmin2.status, 200);
  assert.equal(editAdmin2.data.data.FullName, 'Second Admin Edited');

  // Reset admin2 password -> MustChangePassword = 1 & new strong temp password works
  const resetAdmin2 = await api(`/super-admin/colleges/${collegeAId}/admins/${admin2.UserId}/reset-password`, {
    method: 'POST',
    token: saToken,
    body: {},
  });
  assert.equal(resetAdmin2.status, 200);
  assertStrongTempPassword(resetAdmin2.data.data.temporaryPassword);
  assert.equal(resetAdmin2.data.data.mustChangePassword, true);

  const admin2Login = await api('/auth/login', {
    method: 'POST',
    body: {
      collegeCode: codeA,
      username: admin2User,
      password: resetAdmin2.data.data.temporaryPassword,
      loginType: 'COLLEGE_ADMIN',
    },
  });
  assert.equal(admin2Login.status, 200);
  assert.equal(admin2Login.data.data.user.mustChangePassword, true);
  const admin2Refresh = admin2Login.data.data.refreshToken;

  // Deactivate admin2 -> login blocked & refresh session revoked
  const deactivateAdmin2 = await api(`/super-admin/colleges/${collegeAId}/admins/${admin2.UserId}/status`, {
    method: 'PATCH',
    token: saToken,
    body: { isActive: false },
  });
  assert.equal(deactivateAdmin2.status, 200);
  assert.equal(Boolean(deactivateAdmin2.data.data.IsActive), false);

  const admin2BlockedLogin = await api('/auth/login', {
    method: 'POST',
    body: {
      collegeCode: codeA,
      username: admin2User,
      password: resetAdmin2.data.data.temporaryPassword,
      loginType: 'COLLEGE_ADMIN',
    },
  });
  assert.equal(admin2BlockedLogin.status, 403);

  const admin2RefreshRes = await api('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: admin2Refresh },
  });
  assert.equal(admin2RefreshRes.status, 401);

  // 8. Atomic Replace Admin (replaces admin1 with admin3; admin1 deactivated & session revoked)
  const replaceRes = await api(`/super-admin/colleges/${collegeAId}/admins`, {
    method: 'POST',
    token: saToken,
    body: {
      fullName: 'Replacement Admin Three',
      username: admin3User,
      email: `admin3@${codeA.toLowerCase()}.edu`,
      phone: '9000000003',
      replaceUserId: admin1.UserId,
    },
  });
  assert.equal(replaceRes.status, 201);
  assert.equal(replaceRes.data.data.replacedUserId, admin1.UserId);
  assertStrongTempPassword(replaceRes.data.data.temporaryPassword);

  const oldRefreshRes = await api('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: admin1Refresh },
  });
  assert.equal(oldRefreshRes.status, 401);

  const admin1Blocked = await api('/auth/login', {
    method: 'POST',
    body: {
      collegeCode: codeA,
      username: admin1User,
      password: 'ChangedAdmin@2026!',
      loginType: 'COLLEGE_ADMIN',
    },
  });
  assert.equal(admin1Blocked.status, 403);

  // 9. Cross-college isolation: create College B, ensure College B route cannot mutate College A's admin
  const createB = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: codeB,
      name: `Phase 1 College B ${suffix}`,
      adminFullName: 'College B Admin',
      adminUsername: `p1colb_${suffix}`,
      adminEmail: `adminb@${codeB.toLowerCase()}.edu`,
    },
  });
  assert.equal(createB.status, 201);
  const collegeBId = createB.data.data.college.CollegeId;

  const crossEdit = await api(`/super-admin/colleges/${collegeBId}/admins/${replaceRes.data.data.UserId}`, {
    method: 'PUT',
    token: saToken,
    body: { fullName: 'Hacked', username: admin3User, email: 'hack@test.edu' },
  });
  assert.equal(crossEdit.status, 404);

  const crossReset = await api(`/super-admin/colleges/${collegeBId}/admins/${replaceRes.data.data.UserId}/reset-password`, {
    method: 'POST',
    token: saToken,
    body: {},
  });
  assert.equal(crossReset.status, 404);

  const listAdminsA = await api(`/super-admin/colleges/${collegeAId}/admins`, { token: saToken });
  assert.equal(listAdminsA.status, 200);
  assert.equal(listAdminsA.data.data.length, 3);
  assert.equal(listAdminsA.data.data.filter((a) => a.IsActive).length, 1);
  assert.equal(listAdminsA.data.data.find((a) => a.IsActive).Username, admin3User);

  // Verify branded welcome + reset emails were dispatched via EMAIL ONLY pipeline
  await emailService.flushPendingEmailTasks();
  assert.ok(sentEmails.some((e) => e.to === `admin1@${codeA.toLowerCase()}.edu`));
  assert.ok(sentEmails.some((e) => e.to === `admin2.edited@${codeA.toLowerCase()}.edu`));
  assert.ok(sentEmails.some((e) => e.to === `admin3@${codeA.toLowerCase()}.edu`));
});
