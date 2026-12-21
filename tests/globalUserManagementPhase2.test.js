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
  assert.ok(pwd.length >= 12);
  assert.ok(/[A-Z]/.test(pwd));
  assert.ok(/[a-z]/.test(pwd));
  assert.ok(/[0-9]/.test(pwd));
  assert.ok(/[!@#$%&*]/.test(pwd));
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

test('Phase 2: Global User Management, Filters, Profile Linking, Sessions, RBAC Overrides, Bulk Login Reuse & Isolation', async () => {
  const suffix = Date.now().toString().slice(-6);
  const codeA = `P2A${suffix}`;
  const codeB = `P2B${suffix}`;

  // 1. Super Admin login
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
  const saUserId = saLogin.data.data.user.userId;

  // 2. Onboard College A & College B
  const colARes = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: codeA,
      name: `Phase 2 College A ${suffix}`,
      adminFullName: 'P2 Admin A',
      adminUsername: `p2admina_${suffix}`,
      adminEmail: `admina@${codeA.toLowerCase()}.edu`,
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
      adminFullName: 'P2 Admin B',
      adminUsername: `p2adminb_${suffix}`,
      adminEmail: `adminb@${codeB.toLowerCase()}.edu`,
      adminPassword: 'Password@123',
    },
  });
  assert.equal(colBRes.status, 201);
  const collegeBId = colBRes.data.data.college.CollegeId;

  const adminALogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p2admina_${suffix}`, password: 'Password@123', loginType: 'COLLEGE_ADMIN' },
  });
  assert.equal(adminALogin.status, 200);
  const tokenA = adminALogin.data.data.accessToken;

  const adminBLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeB, username: `p2adminb_${suffix}`, password: 'Password@123', loginType: 'COLLEGE_ADMIN' },
  });
  assert.equal(adminBLogin.status, 200);
  const tokenB = adminBLogin.data.data.accessToken;

  // 3. Seed Academic structure in College A (Session, Dept, Course, Batch, Class)
  const sesRes = await api('/college/academic/sessions', {
    method: 'POST',
    token: tokenA,
    body: { sessionName: `2026-27-${suffix}`, startDate: '2026-06-01', endDate: '2027-05-31', isCurrent: true },
  });
  assert.equal(sesRes.status, 201);
  const sessionId = sesRes.data.data.SessionId;

  const deptRes = await api('/college/academic/departments', {
    method: 'POST',
    token: tokenA,
    body: { departmentCode: `CS${suffix.slice(-3)}`, departmentName: 'Computer Science' },
  });
  assert.equal(deptRes.status, 201);
  const departmentId = deptRes.data.data.DepartmentId;

  const courseRes = await api('/college/academic/courses', {
    method: 'POST',
    token: tokenA,
    body: { courseCode: `BCA${suffix.slice(-2)}`, courseName: 'BCA', departmentId },
  });
  assert.equal(courseRes.status, 201);
  const courseId = courseRes.data.data.CourseId;

  const batchRes = await api('/college/academic/masters/batches', {
    method: 'POST',
    token: tokenA,
    body: { batchName: `BCA-2026-${suffix}`, batchCode: `B${suffix}`, departmentId, courseId, sessionId, startYear: 2026, endYear: 2029 },
  });
  assert.equal(batchRes.status, 201);
  const batchId = batchRes.data.data.BatchId;

  const classRes = await api('/college/academic/classes', {
    method: 'POST',
    token: tokenA,
    body: { courseId, sessionId, className: `BCA Sem 1 ${suffix}`, semesterOrYear: 'Sem 1' },
  });
  assert.equal(classRes.status, 201);
  const classId = classRes.data.data.ClassId;

  // Note: dbo.Staff.UserId is NOT NULL in this schema, so STAFF/HOD accounts always create a linked dbo.Staff profile atomically.
  // Insert two unlinked Student profiles (dbo.Students.UserId IS nullable per migration 008) in College A.
  const stu1Res = await api('/college/students', {
    method: 'POST',
    token: tokenA,
    body: {
      studentName: 'Student One P2',
      mobileNumber: '9222222221',
      email: `stu1@${codeA.toLowerCase()}.edu`,
      courseId,
      departmentId,
      sessionId,
      classId,
      batchId,
      admissionBatch: `B2026-${suffix}`,
    },
  });
  assert.equal(stu1Res.status, 201, `Create student 1 failed: ${JSON.stringify(stu1Res.data)}`);
  const student1Id = stu1Res.data.data.StudentId;

  const stu2Res = await api('/college/students', {
    method: 'POST',
    token: tokenA,
    body: {
      studentName: 'Student Two Bulk P2',
      mobileNumber: '9222222222',
      email: `stu2@${codeA.toLowerCase()}.edu`,
      courseId,
      departmentId,
      sessionId,
      classId,
      batchId,
      admissionBatch: `B2026-${suffix}`,
    },
  });
  assert.equal(stu2Res.status, 201);
  const student2Id = stu2Res.data.data.StudentId;

  // 4. Filter options return college-scoped records & unlinked students
  const optsRes = await api(`/super-admin/users/filter-options?collegeId=${collegeAId}`, { token: saToken });
  assert.equal(optsRes.status, 200);
  assert.ok(optsRes.data.data.departments.some((d) => d.DepartmentId === departmentId));
  assert.ok(optsRes.data.data.courses.some((c) => c.CourseId === courseId));
  assert.ok(optsRes.data.data.sessions.some((s) => s.SessionId === sessionId));
  assert.ok(optsRes.data.data.batches.some((b) => b.BatchId === batchId));
  assert.ok(optsRes.data.data.unlinkedStudents.some((s) => s.StudentId === student1Id));

  // 5. Reject orphan STUDENT account without studentId & reject college-scoped SUPER_ADMIN
  const orphanStu = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: { collegeId: collegeAId, userType: 'STUDENT', fullName: 'Orphan', username: `orphan_${suffix}` },
  });
  assert.equal(orphanStu.status, 400);

  const badSa = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: { collegeId: collegeAId, userType: 'SUPER_ADMIN', fullName: 'BadSA', username: `badsa_${suffix}` },
  });
  assert.equal(badSa.status, 400);

  // 6. Create HOD (new linked Staff), STAFF (new linked Staff with custom StaffCode), STUDENT (existing unlinked Student)
  const hodRes = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: {
      collegeId: collegeAId,
      userType: 'HOD',
      departmentId,
      fullName: 'Dr. HOD Phase2',
      username: `p2hod_${suffix}`,
      email: `hod@${codeA.toLowerCase()}.edu`,
      phone: '9333333331',
    },
  });
  assert.equal(hodRes.status, 201, `HOD create failed: ${JSON.stringify(hodRes.data)}`);
  assert.ok(hodRes.data.data.StaffId, 'HOD must have linked StaffId');
  assertStrongTempPassword(hodRes.data.data.temporaryPassword);
  assert.equal(hodRes.data.data.mustChangePassword, true);

  const staffRes = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: {
      collegeId: collegeAId,
      userType: 'STAFF',
      departmentId,
      staffCode: `PSTF${suffix}`,
      designation: 'Assistant Professor',
      fullName: 'Faculty Phase2',
      username: `p2staff_${suffix}`,
      email: `staff@${codeA.toLowerCase()}.edu`,
    },
  });
  assert.equal(staffRes.status, 201);
  const linkedStaffId = staffRes.data.data.StaffId;
  assert.ok(linkedStaffId, 'STAFF must have linked StaffId');
  assert.equal(staffRes.data.data.StaffCode, `PSTF${suffix}`);
  assertStrongTempPassword(staffRes.data.data.temporaryPassword);

  const stuUserRes = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: {
      collegeId: collegeAId,
      userType: 'STUDENT',
      studentId: student1Id,
      fullName: 'Student One P2',
      username: `p2stu1_${suffix}`,
      email: `stu1@${codeA.toLowerCase()}.edu`,
    },
  });
  assert.equal(stuUserRes.status, 201);
  assert.equal(stuUserRes.data.data.StudentId, student1Id);
  assertStrongTempPassword(stuUserRes.data.data.temporaryPassword);
  const stu1UserId = stuUserRes.data.data.UserId;
  const stu1TempPwd = stuUserRes.data.data.temporaryPassword;

  // Verify DB bcrypt hash + MustChangePassword = 1 + Student link
  const stu1Db = await executeQuery(
    `SELECT u.PasswordHash, u.MustChangePassword, s.UserId AS LinkedUserId
     FROM dbo.Users u INNER JOIN dbo.Students s ON s.UserId = u.UserId
     WHERE u.UserId = @UserId AND s.StudentId = @StudentId`,
    [
      { name: 'UserId', type: sql.Int, value: stu1UserId },
      { name: 'StudentId', type: sql.Int, value: student1Id },
    ]
  );
  assert.equal(stu1Db.recordset.length, 1);
  assert.equal(Boolean(stu1Db.recordset[0].MustChangePassword), true);
  assert.equal(await bcrypt.compare(stu1TempPwd, stu1Db.recordset[0].PasswordHash), true);

  // 7. Filters: college + department + course + session + batch + status + search
  const filteredStu = await api(
    `/super-admin/users?collegeId=${collegeAId}&departmentId=${departmentId}&courseId=${courseId}&sessionId=${sessionId}&batchId=${batchId}&status=ACTIVE&search=${stu1Res.data.data.AdmissionNo}`,
    { token: saToken }
  );
  assert.equal(filteredStu.status, 200);
  assert.equal(filteredStu.data.data.length, 1);
  assert.equal(filteredStu.data.data[0].UserId, stu1UserId);

  // 8. Edit user syncs linked Staff record
  const staffUserId = staffRes.data.data.UserId;
  const editStaff = await api(`/super-admin/users/${staffUserId}`, {
    method: 'PUT',
    token: saToken,
    body: {
      fullName: 'Faculty Synced Name',
      username: `p2staff_${suffix}`,
      email: `synced.staff@${codeA.toLowerCase()}.edu`,
      phone: '9444444444',
      departmentId,
    },
  });
  assert.equal(editStaff.status, 200);
  const stDbAfter = await executeQuery(
    `SELECT FullName, Email, Phone FROM dbo.Staff WHERE StaffId = @Id`,
    [{ name: 'Id', type: sql.Int, value: linkedStaffId }]
  );
  assert.equal(stDbAfter.recordset[0].FullName, 'Faculty Synced Name');
  assert.equal(stDbAfter.recordset[0].Email, `synced.staff@${codeA.toLowerCase()}.edu`);

  // 9. Sessions, Revoke Single, Revoke All, Lock/Unlock, Deactivate, Login History, Reset Password
  const stuLogin1 = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p2stu1_${suffix}`, password: stu1TempPwd, loginType: 'STUDENT' },
  });
  assert.equal(stuLogin1.status, 200);
  assert.equal(stuLogin1.data.data.user.mustChangePassword, true);
  const stuLogin2 = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p2stu1_${suffix}`, password: stu1TempPwd, loginType: 'STUDENT' },
  });
  assert.equal(stuLogin2.status, 200);

  const sessionsRes = await api(`/super-admin/users/${stu1UserId}/sessions`, { token: saToken });
  assert.equal(sessionsRes.status, 200);
  assert.equal(sessionsRes.data.data.length, 2);

  const revokeOne = await api(
    `/super-admin/users/${stu1UserId}/sessions/${sessionsRes.data.data[0].SessionId}`,
    { method: 'DELETE', token: saToken }
  );
  assert.equal(revokeOne.status, 200);

  const revokeAll = await api(`/super-admin/users/${stu1UserId}/sessions`, { method: 'DELETE', token: saToken });
  assert.equal(revokeAll.status, 200);
  assert.equal(revokeAll.data.data.revokedCount, 1);

  // Self-deactivation guard for Super Admin
  const selfDeact = await api(`/super-admin/users/${saUserId}/status`, {
    method: 'PATCH',
    token: saToken,
    body: { action: 'DEACTIVATE' },
  });
  assert.equal(selfDeact.status, 400);

  // Lock & Unlock
  const lockRes = await api(`/super-admin/users/${stu1UserId}/status`, {
    method: 'PATCH',
    token: saToken,
    body: { isLocked: true },
  });
  assert.equal(lockRes.status, 200);
  const lockedFilter = await api(`/super-admin/users?collegeId=${collegeAId}&status=LOCKED`, { token: saToken });
  assert.ok(lockedFilter.data.data.some((u) => u.UserId === stu1UserId));

  const blockedLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p2stu1_${suffix}`, password: stu1TempPwd, loginType: 'STUDENT' },
  });
  assert.equal(blockedLogin.status, 403);

  const unlockRes = await api(`/super-admin/users/${stu1UserId}/status`, {
    method: 'PATCH',
    token: saToken,
    body: { action: 'UNLOCK' },
  });
  assert.equal(unlockRes.status, 200);
  assert.equal(Boolean(unlockRes.data.data.IsLocked), false);

  const loginHistory = await api(`/super-admin/users/${stu1UserId}/login-history`, { token: saToken });
  assert.equal(loginHistory.status, 200);
  assert.ok(loginHistory.data.data.some((h) => h.Status === 'SUCCESS'));
  assert.ok(loginHistory.data.data.some((h) => h.Status === 'BLOCKED'));

  // Reset password -> new temp password + MustChangePassword = 1 + email queued
  const resetRes = await api(`/super-admin/users/${stu1UserId}/reset-password`, {
    method: 'POST',
    token: saToken,
    body: {},
  });
  assert.equal(resetRes.status, 200);
  assertStrongTempPassword(resetRes.data.data.temporaryPassword);
  assert.equal(resetRes.data.data.mustChangePassword, true);

  // 10. RBAC Permission Overrides via Super Admin (must bind UserPermissions.CollegeId = collegeAId)
  const catRes = await api('/super-admin/roles/permissions-catalog', { token: saToken });
  assert.equal(catRes.status, 200);
  const samplePerm = catRes.data.data.find((p) => p.PermissionKey === 'REPORTS.VIEW');
  assert.ok(samplePerm);

  const saveOv = await api(`/super-admin/users/${staffUserId}/permissions`, {
    method: 'PUT',
    token: saToken,
    body: {
      overrides: [{ permissionId: samplePerm.PermissionId, effect: 'DENY' }],
      remarks: 'Phase 2 test override',
    },
  });
  assert.equal(saveOv.status, 200);

  const ovDb = await executeQuery(
    `SELECT CollegeId, Effect FROM dbo.UserPermissions WHERE UserId = @UserId AND PermissionId = @PermId`,
    [
      { name: 'UserId', type: sql.Int, value: staffUserId },
      { name: 'PermId', type: sql.Int, value: samplePerm.PermissionId },
    ]
  );
  assert.equal(ovDb.recordset.length, 1);
  assert.equal(ovDb.recordset[0].CollegeId, collegeAId);
  assert.equal(ovDb.recordset[0].Effect, 'DENY');

  // 11. Reuse Student Bulk Login via Super Admin mount
  const bulkPrev = await api(`/super-admin/colleges/${collegeAId}/student-logins/preview`, {
    method: 'POST',
    token: saToken,
    body: { mode: 'FILTERED', operationType: 'GENERATE', filters: { batchId } },
  });
  assert.equal(bulkPrev.status, 200);
  assert.equal(bulkPrev.data.data.totalMatched, 2);
  assert.equal(bulkPrev.data.data.existingLogins, 1);
  assert.equal(bulkPrev.data.data.withoutLogins, 1);

  const bulkGen = await api(`/super-admin/colleges/${collegeAId}/student-logins/bulk-generate`, {
    method: 'POST',
    token: saToken,
    body: { mode: 'FILTERED', filters: { batchId }, sendEmails: true },
  });
  assert.equal(bulkGen.status, 200);
  assert.equal(bulkGen.data.data.createdCount, 1);
  assert.equal(bulkGen.data.data.skippedExistingCount, 1);

  const stu2Db = await executeQuery(`SELECT UserId FROM dbo.Students WHERE StudentId = @Id`, [
    { name: 'Id', type: sql.Int, value: student2Id },
  ]);
  assert.ok(stu2Db.recordset[0].UserId);

  // 12. Strict Isolation: College Admin cannot access Super Admin Global User or cross-college RBAC routes
  assert.equal((await api('/super-admin/users', { token: tokenA })).status, 403);
  assert.equal((await api(`/super-admin/colleges/${collegeBId}/student-logins`, { token: tokenA })).status, 403);
  assert.equal((await api(`/college/rbac/users/${staffUserId}/permissions`, { token: tokenB })).status, 403);

  // Verify audit logs recorded
  const auditRes = await executeQuery(
    `SELECT ActionType FROM dbo.ActivityLogs WHERE CollegeId = @CollegeId`,
    [{ name: 'CollegeId', type: sql.Int, value: collegeAId }]
  );
  const actions = new Set(auditRes.recordset.map((r) => r.ActionType));
  assert.ok(actions.has('CREATE_GLOBAL_USER'));
  assert.ok(actions.has('UPDATE_GLOBAL_USER'));
  assert.ok(actions.has('REVOKE_SESSION'));
  assert.ok(actions.has('REVOKE_ALL_SESSIONS'));
  assert.ok(actions.has('UNLOCK_USER'));
  assert.ok(actions.has('RESET_PASSWORD'));

  await emailService.flushPendingEmailTasks();
  assert.ok(sentEmails.some((e) => e.to === `hod@${codeA.toLowerCase()}.edu`));
  assert.ok(sentEmails.some((e) => e.to === `stu1@${codeA.toLowerCase()}.edu`));
  assert.ok(sentEmails.some((e) => e.to === `stu2@${codeA.toLowerCase()}.edu`));
});
