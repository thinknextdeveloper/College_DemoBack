const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const nodemailer = require('nodemailer');
const app = require('../src/app');
const { verifyConnection, closePool } = require('../src/database/pool');
const { sql, executeQuery } = require('../src/database/queryExecutor');
const emailService = require('../src/services/email.service');

let server;
let baseUrl;

async function api(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !(body instanceof Buffer)) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? (body instanceof Buffer ? body : JSON.stringify(body)) : undefined,
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data, contentType };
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

test('Phase 1 — Super Admin Colleges Management, Atomic Admin Creation & Module Control', async () => {
  const suffix = Date.now().toString().slice(-6);
  const collegeCode = `P1C${suffix}`;
  const adminUser1 = `p1adm1_${suffix}`;
  const adminUser2 = `p1adm2_${suffix}`;

  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: {
      username: 'superadmin',
      password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!',
      loginType: 'SUPER_ADMIN',
    },
  });
  assert.equal(saLogin.status, 200);
  const saToken = saLogin.data.data.accessToken;

  // 1. Atomic college + initial College Admin with auto-generated strong temp password
  const createRes = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode,
      name: `Phase 1 College ${suffix}`,
      shortName: `P1C`,
      email: `info@${collegeCode.toLowerCase()}.edu`,
      phone: '9876543210',
      city: 'Pune',
      state: 'MH',
      country: 'India',
      adminUsername: adminUser1,
      adminFullName: 'Initial College Admin',
      adminEmail: `admin1@${collegeCode.toLowerCase()}.edu`,
    },
  });
  assert.equal(createRes.status, 201, JSON.stringify(createRes.data));
  const collegeId = createRes.data.data.college.CollegeId;
  const admin1 = createRes.data.data.adminAccount;
  assert.ok(admin1?.UserId);
  assert.ok(admin1?.temporaryPassword && admin1.temporaryPassword.length >= 10);
  assert.match(admin1.temporaryPassword, /[A-Z]/);
  assert.match(admin1.temporaryPassword, /[a-z]/);
  assert.match(admin1.temporaryPassword, /[0-9]/);
  assert.match(admin1.temporaryPassword, /[^A-Za-z0-9]/);

  // 2. First login must flag mustChangePassword = true
  const firstLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode, username: adminUser1, password: admin1.temporaryPassword, loginType: 'COLLEGE_ADMIN' },
  });
  assert.equal(firstLogin.status, 200, JSON.stringify(firstLogin.data));
  assert.equal(Boolean(firstLogin.data.data.user.mustChangePassword), true);

  // 3. Duplicate admin username must rollback college creation atomically
  const dupCode = `P1DUP${suffix}`;
  const rollbackRes = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: dupCode,
      name: `Rollback College ${suffix}`,
      adminUsername: adminUser1,
      adminFullName: 'Duplicate Admin',
    },
  });
  assert.equal(rollbackRes.status, 409);
  const orphanCheck = await executeQuery(
    `SELECT CollegeId FROM dbo.Colleges WHERE CollegeCode = @Code`,
    [{ name: 'Code', type: sql.NVarChar(30), value: dupCode }]
  );
  assert.equal(orphanCheck.recordset.length, 0, 'College must be rolled back on admin conflict');

  // 4. Update college details
  const updCollege = await api(`/super-admin/colleges/${collegeId}`, {
    method: 'PUT',
    token: saToken,
    body: { name: `Phase 1 College Updated ${suffix}`, city: 'Mumbai', status: 'ACTIVE' },
  });
  assert.equal(updCollege.status, 200);
  assert.equal(updCollege.data.data.City, 'Mumbai');

  // 5. Create / Edit / Reset Password / Deactivate / Replace College Admin
  const listAdmins1 = await api(`/super-admin/colleges/${collegeId}/admins`, { token: saToken });
  assert.equal(listAdmins1.status, 200);
  assert.equal(listAdmins1.data.data.length, 1);

  const editAdm = await api(`/super-admin/colleges/${collegeId}/admins/${admin1.UserId}`, {
    method: 'PUT',
    token: saToken,
    body: { username: adminUser1, fullName: 'Initial Admin Edited', email: `edited@${collegeCode.toLowerCase()}.edu`, phone: '9000000001' },
  });
  assert.equal(editAdm.status, 200);
  assert.equal(editAdm.data.data.FullName, 'Initial Admin Edited');

  const resetRes = await api(`/super-admin/colleges/${collegeId}/admins/${admin1.UserId}/reset-password`, {
    method: 'POST',
    token: saToken,
    body: {},
  });
  assert.equal(resetRes.status, 200);
  assert.ok(resetRes.data.data.temporaryPassword);

  const replaceRes = await api(`/super-admin/colleges/${collegeId}/admins`, {
    method: 'POST',
    token: saToken,
    body: {
      username: adminUser2,
      fullName: 'Replacement Admin',
      email: `admin2@${collegeCode.toLowerCase()}.edu`,
      replaceUserId: admin1.UserId,
    },
  });
  assert.equal(replaceRes.status, 201);
  assert.ok(replaceRes.data.data.temporaryPassword);

  const adminsAfter = await api(`/super-admin/colleges/${collegeId}/admins`, { token: saToken });
  const oldAdm = adminsAfter.data.data.find((a) => a.UserId === admin1.UserId);
  assert.equal(Boolean(oldAdm.IsActive), false, 'Replaced admin must be deactivated');

  const reactivateOld = await api(`/super-admin/colleges/${collegeId}/admins/${admin1.UserId}/status`, {
    method: 'PATCH',
    token: saToken,
    body: { isActive: true },
  });
  assert.equal(reactivateOld.status, 200);

  // 6. Module Control excludes SUPER_ADMIN and blocks toggling SUPER_ADMIN
  const modsRes = await api(`/super-admin/colleges/${collegeId}/modules`, { token: saToken });
  assert.equal(modsRes.status, 200);
  assert.equal(modsRes.data.data.some((m) => m.ModuleCode === 'SUPER_ADMIN'), false);

  const blockSuperAdminMod = await api(`/super-admin/colleges/${collegeId}/modules`, {
    method: 'PUT',
    token: saToken,
    body: { modules: [{ moduleCode: 'SUPER_ADMIN', isEnabled: false }] },
  });
  assert.equal(blockSuperAdminMod.status, 400);
});
