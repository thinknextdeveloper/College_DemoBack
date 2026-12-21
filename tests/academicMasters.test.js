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

test('Academic Masters CRUD, Single Current Session, Safe Delete, Integration & CollegeId Isolation', async () => {
  const suffix = Date.now().toString().slice(-6);

  // Login as Super Admin & create two college/;
  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: { username: 'superadmin', password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!' },
  });
  assert.equal(saLogin.status, 200);
  const saToken = saLogin.data.data.accessToken;

  const colA = `ACA${suffix}`;
  const colB = `ACB${suffix}`;
  const resColA = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: { collegeCode: colA, name: `Academic College A ${suffix}`, adminUsername: `aca_${suffix}`, adminFullName: 'Admin A', adminPassword: 'Password@123' },
  });
  assert.equal(resColA.status, 201);
  const adminAUserId = resColA.data.data.adminAccount.UserId;

  const resColB = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: { collegeCode: colB, name: `Academic College B ${suffix}`, adminUsername: `acb_${suffix}`, adminFullName: 'Admin B', adminPassword: 'Password@123' },
  });
  assert.equal(resColB.status, 201);
  const adminBUserId = resColB.data.data.adminAccount.UserId;

  const tokenA = (await api('/auth/login', { method: 'POST', body: { collegeCode: colA, username: `aca_${suffix}`, password: 'Password@123' } })).data.data.accessToken;
  const tokenB = (await api('/auth/login', { method: 'POST', body: { collegeCode: colB, username: `acb_${suffix}`, password: 'Password@123' } })).data.data.accessToken;

  // 1. Academic Sessions: Validation + Single Current Session + Edit + Toggle
  const badSession = await api('/college/academic/sessions', {
    method: 'POST',
    token: tokenA,
    body: { sessionName: 'Invalid', startDate: '2027-06-01', endDate: '2026-06-01' },
  });
  assert.equal(badSession.status, 400);

  const ses1 = await api('/college/academic/sessions', {
    method: 'POST',
    token: tokenA,
    body: { sessionName: `2025-2026-${suffix}`, startDate: '2025-06-01', endDate: '2026-05-31', isCurrent: true },
  });
  assert.equal(ses1.status, 201);
  const ses1Id = ses1.data.data.SessionId;

  const ses2 = await api('/college/academic/sessions', {
    method: 'POST',
    token: tokenA,
    body: { sessionName: `2026-2027-${suffix}`, startDate: '2026-06-01', endDate: '2027-05-31', isCurrent: false },
  });
  assert.equal(ses2.status, 201);
  const ses2Id = ses2.data.data.SessionId;

  const setCurr = await api(`/college/academic/sessions/${ses2Id}/current`, { method: 'PATCH', token: tokenA });
  assert.equal(setCurr.status, 200);

  const listSes = await api('/college/academic/sessions', { token: tokenA });
  const currentOnes = listSes.data.data.filter((s) => s.IsCurrent);
  assert.equal(currentOnes.length, 1);
  assert.equal(currentOnes[0].SessionId, ses2Id);

  const updSes1 = await api(`/college/academic/sessions/${ses1Id}`, {
    method: 'PUT',
    token: tokenA,
    body: { sessionName: `2025-2026-EDITED-${suffix}`, startDate: '2025-06-01', endDate: '2026-05-31', isCurrent: false, isActive: false },
  });
  assert.equal(updSes1.status, 200);
  assert.equal(Boolean(updSes1.data.data.IsActive), false);

  // 2. Departments: Create with Description & HOD, Edit, Toggle, Cross-College HOD Guard
  const crossHod = await api('/college/academic/departments', {
    method: 'POST',
    token: tokenA,
    body: { departmentCode: 'BAD', departmentName: 'Bad Dept', hodUserId: adminBUserId },
  });
  assert.equal(crossHod.status, 403);

  const dept = await api('/college/academic/departments', {
    method: 'POST',
    token: tokenA,
    body: { departmentCode: 'CSE', departmentName: 'Computer Science', description: 'CS & Engineering', hodUserId: adminAUserId },
  });
  assert.equal(dept.status, 201);
  const deptId = dept.data.data.DepartmentId;

  const updDept = await api(`/college/academic/departments/${deptId}`, {
    method: 'PUT',
    token: tokenA,
    body: { departmentCode: 'CSE', departmentName: 'Computer Science & AI', description: 'Updated', hodUserId: adminAUserId, isActive: true },
  });
  assert.equal(updDept.status, 200);
  assert.equal(updDept.data.data.DepartmentName, 'Computer Science & AI');

  // 3. Classes: Create linked to Department + Session, Edit, Toggle
  const cls = await api('/college/academic/classes', {
    method: 'POST',
    token: tokenA,
    body: { className: 'B.Tech CSE Year 1', classCode: `CSEY1-${suffix}`, departmentId: deptId, sessionId: ses2Id },
  });
  assert.equal(cls.status, 201);
  const classId = cls.data.data.ClassId;

  const updCls = await api(`/college/academic/classes/${classId}`, {
    method: 'PUT',
    token: tokenA,
    body: { className: 'B.Tech CSE 1st Year', classCode: `CSEY1-${suffix}`, departmentId: deptId, sessionId: ses2Id, isActive: true },
  });
  assert.equal(updCls.status, 200);

  // 4. Semesters: Create linked to Class + Session, Edit, Toggle
  const sem = await api('/college/academic/semesters', {
    method: 'POST',
    token: tokenA,
    body: {
      semesterName: 'Semester 1',
      semesterNumber: 1,
      semesterCode: `SEM1-${suffix}`,
      classId,
      sessionId: ses2Id,
      startDate: '2026-07-01',
      endDate: '2026-12-20',
    },
  });
  assert.equal(sem.status, 201);
  const semesterId = sem.data.data.SemesterId;

  // 5. Subjects: Validation + Create + Edit + Toggle
  const badSub = await api('/college/academic/subjects', {
    method: 'POST',
    token: tokenA,
    body: { subjectName: 'Bad Sub', subjectCode: `BAD-${suffix}`, maxMarks: 50, passingMarks: 60 },
  });
  assert.equal(badSub.status, 400);

  const sub = await api('/college/academic/subjects', {
    method: 'POST',
    token: tokenA,
    body: {
      subjectName: 'Data Structures',
      subjectCode: `CS201-${suffix}`,
      departmentId: deptId,
      classId,
      semesterId,
      subjectType: 'THEORY',
      credits: 4,
      maxMarks: 100,
      passingMarks: 40,
    },
  });
  assert.equal(sub.status, 201);
  const subjectId = sub.data.data.SubjectId;

  const toggleSub = await api(`/college/academic/subjects/${subjectId}/status`, {
    method: 'PATCH',
    token: tokenA,
    body: { isActive: false },
  });
  assert.equal(toggleSub.status, 200);
  assert.equal(Boolean(toggleSub.data.data.IsActive), false);

  await api(`/college/academic/subjects/${subjectId}/status`, {
    method: 'PATCH',
    token: tokenA,
    body: { isActive: true },
  });

  // 6. Safe Delete Checks (MUST block with 409 Conflict when referenced)
  const delSessionBlocked = await api(`/college/academic/sessions/${ses2Id}`, { method: 'DELETE', token: tokenA });
  assert.equal(delSessionBlocked.status, 409);

  const delDeptBlocked = await api(`/college/academic/departments/${deptId}`, { method: 'DELETE', token: tokenA });
  assert.equal(delDeptBlocked.status, 409);

  const delClassBlocked = await api(`/college/academic/classes/${classId}`, { method: 'DELETE', token: tokenA });
  assert.equal(delClassBlocked.status, 409);

  const delSemBlocked = await api(`/college/academic/semesters/${semesterId}`, { method: 'DELETE', token: tokenA });
  assert.equal(delSemBlocked.status, 409);

  // Unreferenced session can be deleted safely
  const delSes1 = await api(`/college/academic/sessions/${ses1Id}`, { method: 'DELETE', token: tokenA });
  assert.equal(delSes1.status, 200);

  // 7. Integration with Subjects Report & CollegeId Isolation
  const subReport = await api('/college/reports/subjects', { token: tokenA });
  assert.equal(subReport.status, 200);
  assert.ok(subReport.data.data.rows.some((r) => r.SubjectCode === `CS201-${suffix}`));

  // College B cannot mutate College A's records or reference College A's masters
  const crossEdit = await api(`/college/academic/subjects/${subjectId}`, {
    method: 'PUT',
    token: tokenB,
    body: { subjectName: 'Hijacked', subjectCode: 'HIJ', maxMarks: 100, passingMarks: 40 },
  });
  assert.equal(crossEdit.status, 404);

  const crossRefSem = await api('/college/academic/semesters', {
    method: 'POST',
    token: tokenB,
    body: { semesterName: 'Cross Sem', semesterCode: `XSEM-${suffix}`, classId, sessionId: ses2Id },
  });
  assert.equal(crossRefSem.status, 403);
});
