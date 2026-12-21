const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const nodemailer = require('nodemailer');
const app = require('../src/app');
const { verifyConnection, closePool } = require('../src/database/pool');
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

test('Phase 2 — Global User Management, Profile Linking, Sessions, RBAC & Bulk Login Reuse', async () => {
  const suffix = Date.now().toString().slice(-6);
  const codeA = `P2A${suffix}`;
  const codeB = `P2B${suffix}`;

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

  // Create two colleges
  const colARes = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: codeA,
      name: `Phase 2 College A ${suffix}`,
      adminUsername: `p2admA_${suffix}`,
      adminFullName: 'P2 Admin A',
      adminPassword: 'Password@123',
    },
  });
  assert.equal(colARes.status, 201);
  const collegeAId = colARes.data.data.college.CollegeId;

  const colBRes = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: codeB,
      name: `Phase 2 College B ${suffix}`,
      adminUsername: `p2admB_${suffix}`,
      adminFullName: 'P2 Admin B',
      adminPassword: 'Password@123',
    },
  });
  assert.equal(colBRes.status, 201);
  const collegeBId = colBRes.data.data.college.CollegeId;

  const admALogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p2admA_${suffix}`, password: 'Password@123' },
  });
  assert.equal(admALogin.status, 200);
  const admAToken = admALogin.data.data.accessToken;

  // Academic setup in College A
  const sesRes = await api('/college/academic/sessions', {
    method: 'POST',
    token: admAToken,
    body: { sessionName: `2026-27-${suffix}`, startDate: '2026-07-01', endDate: '2027-06-30', isCurrent: true },
  });
  assert.equal(sesRes.status, 201);
  const sessionId = sesRes.data.data.SessionId;

  const deptRes = await api('/college/academic/departments', {
    method: 'POST',
    token: admAToken,
    body: { departmentCode: `CS${suffix}`, departmentName: `CS Dept ${suffix}` },
  });
  assert.equal(deptRes.status, 201);
  const deptId = deptRes.data.data.DepartmentId;

  const courseRes = await api('/college/academic/courses', {
    method: 'POST',
    token: admAToken,
    body: { courseCode: `BCA${suffix}`, courseName: `BCA ${suffix}`, departmentId: deptId, durationYears: 3, totalSemesters: 6 },
  });
  assert.equal(courseRes.status, 201);
  const courseId = courseRes.data.data.CourseId;

  // 1. Create linked STAFF user atomically via Global User Management (no NULL UserId insert into dbo.Staff)
  const staffCreate = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: {
      collegeId: collegeAId,
      userType: 'STAFF',
      departmentId: deptId,
      staffCode: `STF${suffix}`,
      designation: 'Lecturer',
      username: `p2staff_${suffix}`,
      fullName: 'Phase 2 Staff Member',
      email: `staff_${suffix}@${codeA.toLowerCase()}.edu`,
    },
  });
  assert.equal(staffCreate.status, 201, JSON.stringify(staffCreate.data));
  const staffUser = staffCreate.data.data;
  assert.ok(staffUser.temporaryPassword);
  assert.ok(staffUser.StaffId);

  // 2. Create unprovisioned student profile in College A, then link via Global User Management
  const stuProfile = await api('/college/students', {
    method: 'POST',
    token: admAToken,
    body: {
      studentName: 'Phase 2 Student',
      mobileNumber: '9988776655',
      email: `stu_${suffix}@${codeA.toLowerCase()}.edu`,
      courseId,
      departmentId: deptId,
      sessionId,
      rollNo: `R${suffix}`,
    },
  });
  assert.equal(stuProfile.status, 201, JSON.stringify(stuProfile.data));
  const studentId = stuProfile.data.data.StudentId;

  const stuUserCreate = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: {
      collegeId: collegeAId,
      userType: 'STUDENT',
      studentId,
      username: `p2stu_${suffix}`,
      fullName: 'Phase 2 Student',
      email: `stu_${suffix}@${codeA.toLowerCase()}.edu`,
    },
  });
  assert.equal(stuUserCreate.status, 201, JSON.stringify(stuUserCreate.data));

  // 3. Filter options & filtered listing
  const optRes = await api(`/super-admin/users/filter-options?collegeId=${collegeAId}`, { token: saToken });
  assert.equal(optRes.status, 200);
  assert.ok(Array.isArray(optRes.data.data.departments));

  const listRes = await api(`/super-admin/users?collegeId=${collegeAId}&userType=STAFF&departmentId=${deptId}&search=p2staff_${suffix}`, { token: saToken });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.data.data.length, 1);

  // 4. Edit user + sync profile
  const updRes = await api(`/super-admin/users/${staffUser.UserId}`, {
    method: 'PUT',
    token: saToken,
    body: {
      username: `p2staff_${suffix}`,
      fullName: 'Phase 2 Staff Updated',
      email: `staff_${suffix}@${codeA.toLowerCase()}.edu`,
      phone: '9111111111',
      departmentId: deptId,
    },
  });
  assert.equal(updRes.status, 200);

  // 5. Login as staff to create session, list sessions, revoke all, inspect login history
  const staffLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p2staff_${suffix}`, password: staffUser.temporaryPassword },
  });
  assert.equal(staffLogin.status, 200);

  const sessionsRes = await api(`/super-admin/users/${staffUser.UserId}/sessions`, { token: saToken });
  assert.equal(sessionsRes.status, 200);
  assert.ok(sessionsRes.data.data.length >= 1);

  const revokeAll = await api(`/super-admin/users/${staffUser.UserId}/sessions`, { method: 'DELETE', token: saToken });
  assert.equal(revokeAll.status, 200);

  const historyRes = await api(`/super-admin/users/${staffUser.UserId}/login-history`, { token: saToken });
  assert.equal(historyRes.status, 200);
  assert.ok(historyRes.data.data.length >= 1);

  // 6. Status actions (deactivate / unlock / activate) & password reset
  const deact = await api(`/super-admin/users/${staffUser.UserId}/status`, {
    method: 'PATCH',
    token: saToken,
    body: { action: 'DEACTIVATE' },
  });
  assert.equal(deact.status, 200);
  const react = await api(`/super-admin/users/${staffUser.UserId}/status`, {
    method: 'PATCH',
    token: saToken,
    body: { action: 'ACTIVATE' },
  });
  assert.equal(react.status, 200);
  const resetPwd = await api(`/super-admin/users/${staffUser.UserId}/reset-password`, {
    method: 'POST',
    token: saToken,
    body: {},
  });
  assert.equal(resetPwd.status, 200);
  assert.ok(resetPwd.data.data.temporaryPassword);

  // 7. RBAC user overrides via Super Admin global scope
  const permCatalog = await api('/super-admin/roles/permissions-catalog', { token: saToken });
  assert.equal(permCatalog.status, 200);
  const viewStudentPerm = permCatalog.data.data.find((p) => p.PermissionKey === 'STUDENT.VIEW');
  assert.ok(viewStudentPerm);

  const saveOverride = await api(`/super-admin/users/${staffUser.UserId}/permissions`, {
    method: 'PUT',
    token: saToken,
    body: { overrides: [{ permissionId: viewStudentPerm.PermissionId, effect: 'ALLOW' }] },
  });
  assert.equal(saveOverride.status, 200, JSON.stringify(saveOverride.data));

  // 8. Reuse Student Bulk Login route under Super Admin
  const bulkList = await api(`/super-admin/colleges/${collegeAId}/student-logins`, { token: saToken });
  assert.equal(bulkList.status, 200);

  // 9. College Admin A cannot access Super Admin global users or College B data
  const admBlocked = await api('/super-admin/users', { token: admAToken });
  assert.equal(admBlocked.status, 403);
  const crossBulk = await api(`/super-admin/colleges/${collegeBId}/student-logins`, { token: admAToken });
  assert.equal(crossBulk.status, 403);
});
