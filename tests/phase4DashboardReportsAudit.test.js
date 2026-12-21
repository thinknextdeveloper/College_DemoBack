const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const nodemailer = require('nodemailer');
const app = require('../src/app');
const { sql, executeQuery } = require('../src/database/queryExecutor');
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
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : Buffer.from(await res.arrayBuffer());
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

test('Phase 4: All 5 Dashboards, Filtered Reports, Excel/PDF Exports, Permission Checks & Audit Log Isolation', async () => {
  const suffix = Date.now().toString().slice(-6);
  const codeA = `P4A${suffix}`;
  const codeB = `P4B${suffix}`;

  // 1. Super Admin Login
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

  // 2. Create College A & College B
  const colARes = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: codeA,
      name: `Phase 4 College A ${suffix}`,
      adminFullName: 'P4 Admin A',
      adminUsername: `p4admina_${suffix}`,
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
      name: `Phase 4 College B ${suffix}`,
      adminFullName: 'P4 Admin B',
      adminUsername: `p4adminb_${suffix}`,
      adminEmail: `adminb@${codeB.toLowerCase()}.edu`,
      adminPassword: 'Password@123',
    },
  });
  assert.equal(colBRes.status, 201);
  const collegeBId = colBRes.data.data.college.CollegeId;

  const tokenA = (await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p4admina_${suffix}`, password: 'Password@123', loginType: 'COLLEGE_ADMIN' },
  })).data.data.accessToken;

  const tokenB = (await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeB, username: `p4adminb_${suffix}`, password: 'Password@123', loginType: 'COLLEGE_ADMIN' },
  })).data.data.accessToken;

  // 3. Seed College A academic + people + attendance + assignment + exam data
  const sessionId = (await api('/college/academic/sessions', {
    method: 'POST',
    token: tokenA,
    body: { sessionName: `2026-27-${suffix}`, startDate: '2026-06-01', endDate: '2027-05-31', isCurrent: true },
  })).data.data.SessionId;

  const departmentId = (await api('/college/academic/departments', {
    method: 'POST',
    token: tokenA,
    body: { departmentCode: `IT${suffix.slice(-3)}`, departmentName: 'Information Technology' },
  })).data.data.DepartmentId;

  const courseId = (await api('/college/academic/courses', {
    method: 'POST',
    token: tokenA,
    body: { courseCode: `BSC${suffix.slice(-2)}`, courseName: 'BSc IT', departmentId },
  })).data.data.CourseId;

  const classId = (await api('/college/academic/classes', {
    method: 'POST',
    token: tokenA,
    body: { courseId, sessionId, className: `BSc Sem 1 ${suffix}`, semesterOrYear: 'Sem 1' },
  })).data.data.ClassId;

  const subjectId = (await api('/college/academic/subjects', {
    method: 'POST',
    token: tokenA,
    body: { courseId, departmentId, subjectCode: `IT101${suffix.slice(-2)}`, subjectName: 'Operating Systems' },
  })).data.data.SubjectId;

  // HOD + Staff + Student
  const hodCreate = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: {
      collegeId: collegeAId,
      userType: 'HOD',
      departmentId,
      fullName: 'Dr. HOD P4',
      username: `p4hod_${suffix}`,
      email: `hod@${codeA.toLowerCase()}.edu`,
    },
  });
  assert.equal(hodCreate.status, 201);
  const hodToken = (await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p4hod_${suffix}`, password: hodCreate.data.data.temporaryPassword, loginType: 'COLLEGE_ADMIN' },
  })).data.data.accessToken;

  const staffCreate = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: {
      collegeId: collegeAId,
      userType: 'STAFF',
      departmentId,
      fullName: 'Faculty P4',
      username: `p4staff_${suffix}`,
      email: `staff@${codeA.toLowerCase()}.edu`,
    },
  });
  assert.equal(staffCreate.status, 201);
  const staffId = staffCreate.data.data.StaffId;
  const staffToken = (await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p4staff_${suffix}`, password: staffCreate.data.data.temporaryPassword, loginType: 'COLLEGE_ADMIN' },
  })).data.data.accessToken;

  // Allocate staff to class/subject
  const allocRes = await api('/college/academic/allocations', {
    method: 'POST',
    token: tokenA,
    body: { staffId, sessionId, classId, subjectId },
  });
  assert.equal(allocRes.status, 201);

  const stuRes = await api('/college/students', {
    method: 'POST',
    token: tokenA,
    body: { studentName: 'Student P4', mobileNumber: '9123456789', email: `stu@${codeA.toLowerCase()}.edu`, courseId, departmentId, sessionId, classId },
  });
  assert.equal(stuRes.status, 201);
  const studentId = stuRes.data.data.StudentId;

  const stuUserCreate = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: { collegeId: collegeAId, userType: 'STUDENT', studentId, fullName: 'Student P4', username: `p4stu_${suffix}`, email: `stu@${codeA.toLowerCase()}.edu` },
  });
  assert.equal(stuUserCreate.status, 201);
  const stuToken = (await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p4stu_${suffix}`, password: stuUserCreate.data.data.temporaryPassword, loginType: 'STUDENT' },
  })).data.data.accessToken;

  // Record attendance, exam + mark
  const attRes = await api('/college/attendance/students', {
    method: 'POST',
    token: tokenA,
    body: {
      sessionId,
      classId,
      subjectId,
      attendanceDate: '2026-12-20',
      records: [{ studentId, status: 'PRESENT' }],
    },
  });
  assert.equal(attRes.status, 200);

  const examRes = await api('/college/examinations', {
    method: 'POST',
    token: tokenA,
    body: {
      sessionId,
      classId,
      subjectId,
      examName: 'Mid Term P4',
      examType: 'INTERNAL',
      examDate: '2027-01-15',
      maxMarks: 100,
      passingMarks: 40,
    },
  });
  assert.equal(examRes.status, 201);
  const examId = examRes.data.data.ExaminationId;

  const marksRes = await api(`/college/examinations/${examId}/marks`, {
    method: 'POST',
    token: tokenA,
    body: { entries: [{ studentId, marksObtained: 82, grade: 'A', isAbsent: false }] },
  });
  assert.equal(marksRes.status, 200);

  // 4. Test All 5 Dashboards with real SQL numbers
  const saDash = await api('/super-admin/dashboard', { token: saToken });
  assert.equal(saDash.status, 200);
  assert.ok(saDash.data.data.overview.TotalColleges >= 2);
  assert.ok(saDash.data.data.overview.TotalUsers >= 4);
  assert.ok(Array.isArray(saDash.data.data.roleWiseUsers) && saDash.data.data.roleWiseUsers.length > 0);
  assert.ok(Array.isArray(saDash.data.data.moduleUsage) && !saDash.data.data.moduleUsage.some((m) => m.ModuleCode === 'SUPER_ADMIN'));
  assert.ok(Array.isArray(saDash.data.data.recentActivities) && saDash.data.data.recentActivities.length > 0);

  const caDash = await api('/college/dashboard', { token: tokenA });
  assert.equal(caDash.status, 200);
  assert.equal(caDash.data.data.metrics.TotalStudents, 1);
  assert.equal(caDash.data.data.metrics.TotalHods, 1);
  assert.equal(caDash.data.data.metrics.TotalDepartments, 1);
  assert.equal(caDash.data.data.metrics.TotalCourses, 1);
  assert.equal(caDash.data.data.metrics.TotalClasses, 1);
  assert.equal(Number(caDash.data.data.attendanceSummary.AttendancePercentage), 100);
  assert.equal(caDash.data.data.departmentStats.length, 1);

  const hodDash = await api('/staff-panel/hod-dashboard', { token: hodToken });
  assert.equal(hodDash.status, 200);
  assert.equal(hodDash.data.data.department.DepartmentId, departmentId);
  assert.equal(hodDash.data.data.metrics.TotalStudents, 1);
  assert.equal(Number(hodDash.data.data.metrics.PassPercentage), 100);
  assert.equal(Number(hodDash.data.data.metrics.AverageMarksPercentage), 82);
  assert.equal((await api('/staff-panel/hod-dashboard', { token: staffToken })).status, 403);

  const staffDash = await api('/staff-panel/dashboard', { token: staffToken });
  assert.equal(staffDash.status, 200);
  assert.equal(staffDash.data.data.assignedClasses.length, 1);
  assert.equal(Number(staffDash.data.data.attendanceSummary.AttendancePercentage), 100);
  assert.equal(staffDash.data.data.upcomingExams.length, 1);

  const stuDash = await api('/student-panel/dashboard', { token: stuToken });
  assert.equal(stuDash.status, 200);
  assert.equal(Number(stuDash.data.data.attendance.AttendancePercentage), 100);
  assert.equal(stuDash.data.data.marks.length, 1);
  assert.ok(Array.isArray(stuDash.data.data.timetable));
  assert.ok(Array.isArray(stuDash.data.data.notices));

  // 5. Filtered Reports + Pagination + Validation
  const repStu = await api(
    `/college/reports/students?departmentId=${departmentId}&courseId=${courseId}&classId=${classId}&sessionId=${sessionId}&page=1&limit=10`,
    { token: tokenA }
  );
  assert.equal(repStu.status, 200);
  assert.equal(repStu.data.data.rows.length, 1);
  assert.equal(repStu.data.data.meta.total, 1);

  const repAtt = await api(
    `/college/reports/attendance?fromDate=2026-12-01&toDate=2026-12-31&classId=${classId}`,
    { token: tokenA }
  );
  assert.equal(repAtt.status, 200);
  assert.equal(repAtt.data.data.rows.length, 1);
  assert.equal(repAtt.data.data.rows[0].PresentCount, 1);

  const repDept = await api(`/college/reports/department_performance?departmentId=${departmentId}`, { token: tokenA });
  assert.equal(repDept.status, 200);
  assert.equal(Number(repDept.data.data.rows[0].PassPct), 100);

  const badDate = await api('/college/reports/students?fromDate=2026-12-31&toDate=2026-12-01', { token: tokenA });
  assert.equal(badDate.status, 400);

  // Super Admin global report
  const saRep = await api(`/super-admin/reports/exam_results?collegeId=${collegeAId}&departmentId=${departmentId}`, { token: saToken });
  assert.equal(saRep.status, 200);
  assert.equal(saRep.data.data.rows.length, 1);
  assert.equal(saRep.data.data.rows[0].ResultStatus, 'PASS');

  // 6. Excel & PDF Exports + Audit Logging
  const xlRes = await api(`/college/reports/students?format=excel&departmentId=${departmentId}`, { token: tokenA });
  assert.equal(xlRes.status, 200);
  assert.equal(xlRes.data.slice(0, 2).toString('ascii'), 'PK');

  const pdfRes = await api(`/college/reports/students?format=pdf&departmentId=${departmentId}`, { token: tokenA });
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.data.slice(0, 5).toString('ascii'), '%PDF-');

  const saAuditXl = await api(`/super-admin/activity-logs?collegeId=${collegeAId}&format=excel`, { token: saToken });
  assert.equal(saAuditXl.status, 200);
  assert.equal(saAuditXl.data.slice(0, 2).toString('ascii'), 'PK');

  const saLoginPdf = await api(`/super-admin/login-history?collegeId=${collegeAId}&format=pdf`, { token: saToken });
  assert.equal(saLoginPdf.status, 200);
  assert.equal(saLoginPdf.data.slice(0, 5).toString('ascii'), '%PDF-');

  // Permission enforcement: STAFF with REPORTS.VIEW ONLY (no REPORTS.EXPORT) gets 403 on export
  const catRes = await api('/super-admin/roles/permissions-catalog', { token: saToken });
  const exportPerm = catRes.data.data.find((p) => p.PermissionKey === 'REPORTS.EXPORT');
  const denyExport = await api(`/super-admin/users/${staffCreate.data.data.UserId}/permissions`, {
    method: 'PUT',
    token: saToken,
    body: { overrides: [{ permissionId: exportPerm.PermissionId, effect: 'DENY' }] },
  });
  assert.equal(denyExport.status, 200);
  const staffExportToken = (await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p4staff_${suffix}`, password: staffCreate.data.data.temporaryPassword, loginType: 'COLLEGE_ADMIN' },
  })).data.data.accessToken;
  assert.equal((await api('/college/reports/students', { token: staffExportToken })).status, 200);
  assert.equal((await api('/college/reports/students?format=excel', { token: staffExportToken })).status, 403);
  assert.equal((await api('/college/reports/students?format=pdf', { token: staffExportToken })).status, 403);

  // 7. Audit Log Isolation (College A cannot see College B or Super Admin routes)
  const auditA = await api('/college/settings/audit-logs', { token: tokenA });
  assert.equal(auditA.status, 200);
  assert.ok(auditA.data.data.every((r) => r.CollegeId === collegeAId));
  assert.ok(auditA.data.data.some((r) => r.ActionType === 'EXPORT_REPORT'));

  const loginHistA = await api('/college/settings/login-history', { token: tokenA });
  assert.equal(loginHistA.status, 200);
  assert.ok(loginHistA.data.data.every((r) => r.CollegeId === collegeAId));

  const permHistA = await api('/college/settings/permission-history', { token: tokenA });
  assert.equal(permHistA.status, 200);

  assert.equal((await api(`/college/settings/audit-logs?collegeId=${collegeBId}`, { token: tokenA })).status, 403);
  assert.equal((await api('/super-admin/activity-logs', { token: tokenA })).status, 403);
  assert.equal((await api('/super-admin/login-history', { token: tokenA })).status, 403);
  assert.equal((await api('/super-admin/reports/students', { token: tokenA })).status, 403);

  // Double-check DB audit rows
  const expCount = await executeQuery(
    `SELECT COUNT(*) AS Cnt FROM dbo.ActivityLogs WHERE CollegeId = @CollegeId AND ActionType = N'EXPORT_REPORT'`,
    [{ name: 'CollegeId', type: sql.Int, value: collegeAId }]
  );
  assert.ok(expCount.recordset[0].Cnt >= 2);
});
