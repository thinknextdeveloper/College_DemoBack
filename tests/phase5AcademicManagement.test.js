const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const nodemailer = require('nodemailer');
const app = require('../src/app');
const { verifyConnection, closePool } = require('../src/database/pool');
const { generateExcelBuffer } = require('../src/utils/excel.util');
const emailService = require('../src/services/email.service');

let server;
let baseUrl;

async function api(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !(body instanceof FormData) && !(body instanceof Buffer)) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? (body instanceof FormData || body instanceof Buffer ? body : JSON.stringify(body)) : undefined,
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

test('Phase 5 — Complete Academic CRUD, Allocation Guards, Timetable Conflicts, Calendar, Bulk Excel & HOD Scope', async () => {
  const suffix = Date.now().toString().slice(-6);
  const codeA = `P5A${suffix}`;
  const codeB = `P5B${suffix}`;

  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: {
      username: 'superadmin',
      password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!',
      loginType: 'SUPER_ADMIN',
    },
  });
  const saToken = saLogin.data.data.accessToken;

  const colA = (await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: { collegeCode: codeA, name: `P5 College A ${suffix}`, adminUsername: `p5admA_${suffix}`, adminFullName: 'P5 Admin A', adminPassword: 'Password@123' },
  })).data.data.college;
  const colB = (await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: { collegeCode: codeB, name: `P5 College B ${suffix}`, adminUsername: `p5admB_${suffix}`, adminFullName: 'P5 Admin B', adminPassword: 'Password@123' },
  })).data.data.college;

  const admAToken = (await api('/auth/login', { method: 'POST', body: { collegeCode: codeA, username: `p5admA_${suffix}`, password: 'Password@123' } })).data.data.accessToken;
  const admBToken = (await api('/auth/login', { method: 'POST', body: { collegeCode: codeB, username: `p5admB_${suffix}`, password: 'Password@123' } })).data.data.accessToken;

  // 1. Academic masters CRUD in College A
  const sessionId = (await api('/college/academic/sessions', {
    method: 'POST',
    token: admAToken,
    body: { sessionName: `2026-27-${suffix}`, startDate: '2026-07-01', endDate: '2027-06-30', isCurrent: true },
  })).data.data.SessionId;
  const deptA1 = (await api('/college/academic/departments', {
    method: 'POST',
    token: admAToken,
    body: { departmentCode: `CSE${suffix}`, departmentName: `CSE ${suffix}` },
  })).data.data.DepartmentId;
  const deptA2 = (await api('/college/academic/departments', {
    method: 'POST',
    token: admAToken,
    body: { departmentCode: `ME${suffix}`, departmentName: `ME ${suffix}` },
  })).data.data.DepartmentId;
  const courseId = (await api('/college/academic/courses', {
    method: 'POST',
    token: admAToken,
    body: { courseCode: `BE${suffix}`, courseName: `BE CSE ${suffix}`, departmentId: deptA1, durationYears: 4, totalSemesters: 8 },
  })).data.data.CourseId;
  const classId = (await api('/college/academic/classes', {
    method: 'POST',
    token: admAToken,
    body: { className: `BE-1-${suffix}`, departmentId: deptA1, courseId, sessionId },
  })).data.data.ClassId;
  const semesterId = (await api('/college/academic/semesters', {
    method: 'POST',
    token: admAToken,
    body: { semesterName: `Sem 1`, semesterNumber: 1, semesterCode: `S1${suffix}`, courseId, classId, sessionId },
  })).data.data.SemesterId;
  const sectionId = (await api('/college/academic/sections', {
    method: 'POST',
    token: admAToken,
    body: { classId, sectionName: 'A', capacity: 60 },
  })).data.data.SectionId;
  const subjectId = (await api('/college/academic/subjects', {
    method: 'POST',
    token: admAToken,
    body: { subjectCode: `DS${suffix}`, subjectName: `Data Structures`, departmentId: deptA1, courseId, classId, semesterId, subjectType: 'THEORY', credits: 4, maxMarks: 100, passingMarks: 40 },
  })).data.data.SubjectId;

  // Create Staff & HOD
  const staffCreate = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: { collegeId: colA.CollegeId, userType: 'STAFF', departmentId: deptA1, username: `p5stf_${suffix}`, fullName: 'Prof P5', password: 'Password@123' },
  });
  const staffId = staffCreate.data.data.StaffId;

  const hodCreate = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: { collegeId: colA.CollegeId, userType: 'HOD', departmentId: deptA1, username: `p5hod_${suffix}`, fullName: 'HOD P5', password: 'Password@123' },
  });
  assert.equal(hodCreate.status, 201);
  const hodToken = (await api('/auth/login', { method: 'POST', body: { collegeCode: codeA, username: `p5hod_${suffix}`, password: 'Password@123' } })).data.data.accessToken;

  // 2. Staff Subject Allocation duplicate guard (409)
  const alloc1 = await api('/college/academic/allocations', {
    method: 'POST',
    token: admAToken,
    body: { staffId, sessionId, departmentId: deptA1, courseId, classId, semesterId, sectionId, subjectId },
  });
  assert.equal(alloc1.status, 201, JSON.stringify(alloc1.data));

  const allocDup = await api('/college/academic/allocations', {
    method: 'POST',
    token: admAToken,
    body: { staffId, sessionId, departmentId: deptA1, courseId, classId, semesterId, sectionId, subjectId },
  });
  assert.equal(allocDup.status, 409);

  // 3. Timetable conflict detection & update
  const tt1 = await api('/college/academic/timetables', {
    method: 'POST',
    token: admAToken,
    body: { sessionId, classId, sectionId, subjectId, staffId, dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '10:00', roomNo: 'R101' },
  });
  assert.equal(tt1.status, 201, JSON.stringify(tt1.data));
  const ttId = tt1.data.data.TimetableId;

  const ttConflict = await api('/college/academic/timetables', {
    method: 'POST',
    token: admAToken,
    body: { sessionId, classId, sectionId, subjectId, staffId, dayOfWeek: 'MONDAY', startTime: '09:30', endTime: '10:30', roomNo: 'R101' },
  });
  assert.equal(ttConflict.status, 409);

  const ttUpd = await api(`/college/academic/timetables/${ttId}`, {
    method: 'PUT',
    token: admAToken,
    body: { sessionId, classId, sectionId, subjectId, staffId, dayOfWeek: 'TUESDAY', startTime: '10:00', endTime: '11:00', roomNo: 'R102' },
  });
  assert.equal(ttUpd.status, 200);

  // 4. Calendar CRUD using PK CalendarId & Holiday CRUD using PK HolidayId
  const calCreate = await api('/college/academic/calendar', {
    method: 'POST',
    token: admAToken,
    body: { title: `Annual Day ${suffix}`, eventType: 'EVENT', startDate: '2026-10-10', endDate: '2026-10-11' },
  });
  assert.equal(calCreate.status, 201);
  const calendarId = calCreate.data.data.CalendarId;
  assert.ok(calendarId);

  const calUpd = await api(`/college/academic/calendar/${calendarId}`, {
    method: 'PUT',
    token: admAToken,
    body: { title: `Annual Day Updated ${suffix}`, eventType: 'EVENT', startDate: '2026-10-10', endDate: '2026-10-12' },
  });
  assert.equal(calUpd.status, 200);

  const calDel = await api(`/college/academic/calendar/${calendarId}`, { method: 'DELETE', token: admAToken });
  assert.equal(calDel.status, 200);

  const holCreate = await api('/college/academic/holidays', {
    method: 'POST',
    token: admAToken,
    body: { holidayName: `Test Holiday ${suffix}`, holidayDate: '2026-08-15', description: 'Holiday' },
  });
  assert.equal(holCreate.status, 201);
  const holidayId = holCreate.data.data.HolidayId;
  assert.ok(holidayId);
  assert.equal((await api(`/college/academic/holidays/${holidayId}`, { method: 'PUT', token: admAToken, body: { holidayName: 'Holiday Upd', holidayDate: '2026-08-15', description: 'Upd' } })).status, 200);
  assert.equal((await api(`/college/academic/holidays/${holidayId}`, { method: 'DELETE', token: admAToken })).status, 200);

  // 5. HOD department scoping
  const hodCrossDept = await api(`/college/academic/subjects?departmentId=${deptA2}`, { token: hodToken });
  assert.equal(hodCrossDept.status, 403);

  // 6. Cross-college isolation
  const colBSubjects = await api('/college/academic/subjects', { token: admBToken });
  assert.equal(colBSubjects.status, 200);
  assert.equal(colBSubjects.data.data.length, 0);
  const crossDel = await api(`/college/academic/subjects/${subjectId}`, { method: 'DELETE', token: admBToken });
  assert.equal(crossDel.status, 404);

  // 7. Excel Export & Bulk Import with duplicate detection
  for (const entity of ['sessions', 'departments', 'courses', 'classes', 'semesters', 'sections', 'subjects']) {
    const exp = await api(`/college/academic/export-excel/${entity}`, { token: admAToken });
    assert.equal(exp.status, 200, `Export ${entity} failed`);
    assert.ok(exp.contentType.includes('spreadsheetml'));
  }

  const deptXlsx = await generateExcelBuffer({
    sheetName: 'Departments',
    columns: [
      { header: 'DepartmentCode', key: 'DepartmentCode' },
      { header: 'DepartmentName', key: 'DepartmentName' },
      { header: 'Description', key: 'Description' },
    ],
    rows: [
      { DepartmentCode: `CSE${suffix}`, DepartmentName: 'Duplicate Dept', Description: 'Skip' },
      { DepartmentCode: `AI${suffix}`, DepartmentName: `AI Dept ${suffix}`, Description: 'New' },
      { DepartmentCode: '', DepartmentName: 'Invalid Row', Description: 'Fail' },
    ],
  });
  const fd = new FormData();
  fd.append('file', new Blob([deptXlsx], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'departments.xlsx');
  const imp = await api('/college/academic/bulk-import/departments', { method: 'POST', token: admAToken, body: fd });
  assert.equal(imp.status, 200, JSON.stringify(imp.data));
  assert.equal(imp.data.data.createdCount, 1);
  assert.equal(imp.data.data.skippedDuplicatesCount, 1);
  assert.equal(imp.data.data.failedCount, 1);

  // 8. Academic audit history captured
  const logs = await api('/college/settings/audit-logs?moduleCode=ACADEMIC', { token: admAToken });
  assert.equal(logs.status, 200);
  assert.ok(logs.data.data.length >= 5);
  assert.ok(colB.CollegeId !== colA.CollegeId);
});
