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

test('Phase 4 — All 5 Live Dashboards, 12 Reports, Excel/PDF Exports & Isolated Audit Logs', async () => {
  const suffix = Date.now().toString().slice(-6);
  const codeA = `P4A${suffix}`;
  const codeB = `P4B${suffix}`;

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

  // Create Colleges A and B
  const colARes = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: codeA,
      name: `Phase 4 College A ${suffix}`,
      adminUsername: `p4admA_${suffix}`,
      adminFullName: 'P4 Admin A',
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
      adminUsername: `p4admB_${suffix}`,
      adminFullName: 'P4 Admin B',
      adminPassword: 'Password@123',
    },
  });
  assert.equal(colBRes.status, 201);

  const admALogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p4admA_${suffix}`, password: 'Password@123' },
  });
  assert.equal(admALogin.status, 200);
  const admAToken = admALogin.data.data.accessToken;

  const admBLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeB, username: `p4admB_${suffix}`, password: 'Password@123' },
  });
  assert.equal(admBLogin.status, 200);
  const admBToken = admBLogin.data.data.accessToken;

  // Academic setup in College A
  const sessionId = (await api('/college/academic/sessions', {
    method: 'POST',
    token: admAToken,
    body: { sessionName: `2026-27-${suffix}`, startDate: '2026-07-01', endDate: '2027-06-30', isCurrent: true },
  })).data.data.SessionId;
  const deptId = (await api('/college/academic/departments', {
    method: 'POST',
    token: admAToken,
    body: { departmentCode: `EC${suffix}`, departmentName: `Electronics ${suffix}` },
  })).data.data.DepartmentId;
  const courseId = (await api('/college/academic/courses', {
    method: 'POST',
    token: admAToken,
    body: { courseCode: `BTECH${suffix}`, courseName: `BTech ${suffix}`, departmentId: deptId, durationYears: 4, totalSemesters: 8 },
  })).data.data.CourseId;
  const classId = (await api('/college/academic/classes', {
    method: 'POST',
    token: admAToken,
    body: { className: `BTech-1-${suffix}`, departmentId: deptId, courseId, sessionId },
  })).data.data.ClassId;
  const subjectId = (await api('/college/academic/subjects', {
    method: 'POST',
    token: admAToken,
    body: { subjectCode: `SUB${suffix}`, subjectName: `Circuits ${suffix}`, departmentId: deptId, courseId, classId, credits: 4, maxMarks: 100, passingMarks: 40 },
  })).data.data.SubjectId;

  // Create HOD, Staff, Student
  const hodCreate = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: { collegeId: collegeAId, userType: 'HOD', departmentId: deptId, username: `p4hod_${suffix}`, fullName: 'P4 HOD', password: 'Password@123' },
  });
  assert.equal(hodCreate.status, 201);

  const staffCreate = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: { collegeId: collegeAId, userType: 'STAFF', departmentId: deptId, username: `p4stf_${suffix}`, fullName: 'P4 Staff', password: 'Password@123' },
  });
  assert.equal(staffCreate.status, 201);

  const stuCreate = await api('/college/students', {
    method: 'POST',
    token: admAToken,
    body: { studentName: 'P4 Student', mobileNumber: '9888877777', courseId, departmentId: deptId, classId, sessionId, rollNo: `P4R${suffix}` },
  });
  assert.equal(stuCreate.status, 201);
  const studentId = stuCreate.data.data.StudentId;

  const stuLoginCreate = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: { collegeId: collegeAId, userType: 'STUDENT', studentId, username: `p4stu_${suffix}`, fullName: 'P4 Student', password: 'Password@123' },
  });
  assert.equal(stuLoginCreate.status, 201);

  // Mark attendance & publish exam with marks using { entries: [...] }
  const attRes = await api('/college/attendance/students', {
    method: 'POST',
    token: admAToken,
    body: {
      sessionId,
      classId,
      subjectId,
      attendanceDate: new Date().toISOString().slice(0, 10),
      records: [{ studentId, status: 'PRESENT' }],
    },
  });
  assert.equal(attRes.status, 200, JSON.stringify(attRes.data));

  const examRes = await api('/college/examinations', {
    method: 'POST',
    token: admAToken,
    body: {
      sessionId,
      classId,
      subjectId,
      examName: `Midterm ${suffix}`,
      examType: 'INTERNAL',
      examDate: new Date().toISOString().slice(0, 10),
      maxMarks: 100,
      passingMarks: 40,
    },
  });
  assert.equal(examRes.status, 201);
  const examId = examRes.data.data.ExaminationId;

  const marksRes = await api(`/college/examinations/${examId}/marks`, {
    method: 'POST',
    token: admAToken,
    body: { entries: [{ studentId, marksObtained: 88, isAbsent: false }] },
  });
  assert.equal(marksRes.status, 200, JSON.stringify(marksRes.data));

  await api(`/college/examinations/${examId}/publish`, { method: 'PATCH', token: admAToken });

  // Login HOD, Staff, Student
  const hodToken = (await api('/auth/login', { method: 'POST', body: { collegeCode: codeA, username: `p4hod_${suffix}`, password: 'Password@123' } })).data.data.accessToken;
  const staffToken = (await api('/auth/login', { method: 'POST', body: { collegeCode: codeA, username: `p4stf_${suffix}`, password: 'Password@123' } })).data.data.accessToken;
  const stuToken = (await api('/auth/login', { method: 'POST', body: { collegeCode: codeA, username: `p4stu_${suffix}`, password: 'Password@123' } })).data.data.accessToken;

  // 1. All 5 live SQL dashboards
  const saDash = await api('/super-admin/dashboard', { token: saToken });
  assert.equal(saDash.status, 200);
  assert.ok(Array.isArray(saDash.data.data.roleWiseUsers));
  assert.ok(Array.isArray(saDash.data.data.moduleUsage));
  assert.equal(saDash.data.data.moduleUsage.some((m) => m.ModuleCode === 'SUPER_ADMIN'), false);

  const colDash = await api('/college/dashboard', { token: admAToken });
  assert.equal(colDash.status, 200);
  assert.ok(colDash.data.data.metrics.TotalStudents >= 1);
  assert.ok(colDash.data.data.metrics.TotalHods >= 1);
  assert.ok(colDash.data.data.metrics.TotalDepartments >= 1);
  assert.ok(colDash.data.data.attendanceSummary);
  assert.ok(Array.isArray(colDash.data.data.departmentStats));

  const hodDash = await api('/staff-panel/hod-dashboard', { token: hodToken });
  assert.equal(hodDash.status, 200, JSON.stringify(hodDash.data));
  assert.equal(Number(hodDash.data.data.metrics.PassPercentage), 100);

  const staffBlockedHodDash = await api('/staff-panel/hod-dashboard', { token: staffToken });
  assert.equal(staffBlockedHodDash.status, 403);

  const staffDash = await api('/staff-panel/dashboard', { token: staffToken });
  assert.equal(staffDash.status, 200);

  const stuDash = await api('/student-panel/dashboard', { token: stuToken });
  assert.equal(stuDash.status, 200);
  assert.ok(Array.isArray(stuDash.data.data.timetable));
  assert.ok(Array.isArray(stuDash.data.data.notices));

  // 2. All 12 report types + validation + Excel & PDF export
  const reportTypes = [
    'enquiries', 'registrations', 'admissions', 'students', 'staff',
    'attendance', 'subjects', 'assignments', 'exam_results',
    'department_performance', 'batch_admissions', 'batch_students',
  ];
  for (const type of reportTypes) {
    const r = await api(`/college/reports/${type}?page=1&limit=10`, { token: admAToken });
    assert.equal(r.status, 200, `Report ${type} failed: ${JSON.stringify(r.data)}`);
    assert.ok(r.data.data.meta);
  }

  const badDate = await api('/college/reports/students?fromDate=2026-12-31&toDate=2026-01-01', { token: admAToken });
  assert.equal(badDate.status, 400);

  const excelRes = await api('/college/reports/students?format=excel', { token: admAToken });
  assert.equal(excelRes.status, 200);
  assert.ok(excelRes.contentType.includes('spreadsheetml'));

  const pdfRes = await api('/college/reports/students?format=pdf', { token: admAToken });
  assert.equal(pdfRes.status, 200);
  assert.ok(pdfRes.contentType.includes('application/pdf'));
  assert.equal(pdfRes.data.slice(0, 4).toString(), '%PDF');

  // Super Admin global report + export
  const saRpt = await api(`/super-admin/reports/students?collegeId=${collegeAId}`, { token: saToken });
  assert.equal(saRpt.status, 200);
  assert.equal(saRpt.data.data.rows.length, 1);

  // 3. Separate & isolated audit logs
  const colAAudit = await api('/college/settings/audit-logs', { token: admAToken });
  assert.equal(colAAudit.status, 200);
  const colBAudit = await api('/college/settings/audit-logs', { token: admBToken });
  assert.equal(colBAudit.status, 200);
  assert.equal(colBAudit.data.data.some((l) => l.CollegeId === collegeAId), false, 'College B must not see College A audit logs');

  const colALoginHist = await api('/college/settings/login-history', { token: admAToken });
  assert.equal(colALoginHist.status, 200);

  const colAPermHist = await api('/college/settings/permission-history', { token: admAToken });
  assert.equal(colAPermHist.status, 200);

  const saActExcel = await api('/super-admin/activity-logs?format=excel', { token: saToken });
  assert.equal(saActExcel.status, 200);
  const saLoginPdf = await api('/super-admin/login-history?format=pdf', { token: saToken });
  assert.equal(saLoginPdf.status, 200);
});
