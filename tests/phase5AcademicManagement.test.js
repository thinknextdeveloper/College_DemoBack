const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const ExcelJS = require('exceljs');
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
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data, contentType };
}

async function buildXlsxBuffer(headers, rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Import');
  ws.addRow(headers);
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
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

test('Phase 5: Timetable Conflicts, Allocation Duplicate Guard, Calendar/Holiday CRUD, Excel Bulk Import/Export, HOD Scope & Audit', async () => {
  const suffix = Date.now().toString().slice(-6);
  const codeA = `P5A${suffix}`;
  const codeB = `P5B${suffix}`;

  const saToken = (await api('/auth/login', {
    method: 'POST',
    body: {
      collegeCode: null,
      username: 'superadmin',
      password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!',
      loginType: 'SUPER_ADMIN',
    },
  })).data.data.accessToken;

  const collegeAId = (await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: { collegeCode: codeA, name: `Phase 5 College A ${suffix}`, adminFullName: 'P5 Admin A', adminUsername: `p5admina_${suffix}`, adminPassword: 'Password@123' },
  })).data.data.college.CollegeId;

  await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: { collegeCode: codeB, name: `Phase 5 College B ${suffix}`, adminFullName: 'P5 Admin B', adminUsername: `p5adminb_${suffix}`, adminPassword: 'Password@123' },
  });

  const tokenA = (await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p5admina_${suffix}`, password: 'Password@123', loginType: 'COLLEGE_ADMIN' },
  })).data.data.accessToken;

  const tokenB = (await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeB, username: `p5adminb_${suffix}`, password: 'Password@123', loginType: 'COLLEGE_ADMIN' },
  })).data.data.accessToken;

  // 1. Setup Session, 2 Departments, Courses, Classes, Sections, Subjects, Staff
  const sessionId = (await api('/college/academic/sessions', {
    method: 'POST',
    token: tokenA,
    body: { sessionName: `2026-27-${suffix}`, startDate: '2026-06-01', endDate: '2027-05-31', isCurrent: true },
  })).data.data.SessionId;

  const dept1Id = (await api('/college/academic/departments', {
    method: 'POST',
    token: tokenA,
    body: { departmentCode: `CSE${suffix.slice(-2)}`, departmentName: 'Computer Science' },
  })).data.data.DepartmentId;

  const dept2Id = (await api('/college/academic/departments', {
    method: 'POST',
    token: tokenA,
    body: { departmentCode: `ECE${suffix.slice(-2)}`, departmentName: 'Electronics' },
  })).data.data.DepartmentId;

  const course1Id = (await api('/college/academic/courses', {
    method: 'POST',
    token: tokenA,
    body: { courseCode: `BC${suffix.slice(-3)}`, courseName: 'BCA', departmentId: dept1Id },
  })).data.data.CourseId;

  const course2Id = (await api('/college/academic/courses', {
    method: 'POST',
    token: tokenA,
    body: { courseCode: `EC${suffix.slice(-3)}`, courseName: 'BTech ECE', departmentId: dept2Id },
  })).data.data.CourseId;

  const class1Id = (await api('/college/academic/classes', {
    method: 'POST',
    token: tokenA,
    body: { courseId: course1Id, departmentId: dept1Id, sessionId, className: `BCA Y1 ${suffix}`, semesterOrYear: 'Sem 1' },
  })).data.data.ClassId;

  const class2Id = (await api('/college/academic/classes', {
    method: 'POST',
    token: tokenA,
    body: { courseId: course2Id, departmentId: dept2Id, sessionId, className: `ECE Y1 ${suffix}`, semesterOrYear: 'Sem 1' },
  })).data.data.ClassId;

  const sec1Id = (await api('/college/academic/sections', {
    method: 'POST',
    token: tokenA,
    body: { classId: class1Id, sectionName: 'A', capacity: 60 },
  })).data.data.SectionId;

  const sec2Id = (await api('/college/academic/sections', {
    method: 'POST',
    token: tokenA,
    body: { classId: class2Id, sectionName: 'A', capacity: 60 },
  })).data.data.SectionId;

  const sub1Id = (await api('/college/academic/subjects', {
    method: 'POST',
    token: tokenA,
    body: { courseId: course1Id, departmentId: dept1Id, subjectCode: `DS${suffix.slice(-3)}`, subjectName: 'Data Structures' },
  })).data.data.SubjectId;

  const staff1Res = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: { collegeId: collegeAId, userType: 'STAFF', departmentId: dept1Id, fullName: 'Prof. One', username: `p5stf1_${suffix}` },
  });
  assert.equal(staff1Res.status, 201);
  const staff1Id = staff1Res.data.data.StaffId;

  const hod1Res = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: { collegeId: collegeAId, userType: 'HOD', departmentId: dept1Id, fullName: 'Dr. HOD CSE', username: `p5hod1_${suffix}` },
  });
  assert.equal(hod1Res.status, 201);
  const hod1Token = (await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `p5hod1_${suffix}`, password: hod1Res.data.data.temporaryPassword, loginType: 'COLLEGE_ADMIN' },
  })).data.data.accessToken;

  // 2. Staff Subject Allocation Duplicate Guard
  const alloc1 = await api('/college/academic/allocations', {
    method: 'POST',
    token: tokenA,
    body: { staffId: staff1Id, departmentId: dept1Id, courseId: course1Id, sessionId, classId: class1Id, sectionId: sec1Id, subjectId: sub1Id },
  });
  assert.equal(alloc1.status, 201);

  const allocDup = await api('/college/academic/allocations', {
    method: 'POST',
    token: tokenA,
    body: { staffId: staff1Id, departmentId: dept1Id, courseId: course1Id, sessionId, classId: class1Id, sectionId: sec1Id, subjectId: sub1Id },
  });
  assert.equal(allocDup.status, 409, 'Duplicate staff allocation must return 409');

  // 3. Timetable Conflict Detection & Update
  const badTime = await api('/college/academic/timetables', {
    method: 'POST',
    token: tokenA,
    body: { sessionId, classId: class1Id, sectionId: sec1Id, subjectId: sub1Id, staffId: staff1Id, dayOfWeek: 'MONDAY', startTime: '11:00', endTime: '10:00', roomNo: 'R101' },
  });
  assert.equal(badTime.status, 400);

  const tt1 = await api('/college/academic/timetables', {
    method: 'POST',
    token: tokenA,
    body: { sessionId, classId: class1Id, sectionId: sec1Id, subjectId: sub1Id, staffId: staff1Id, dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '10:00', roomNo: 'R101' },
  });
  assert.equal(tt1.status, 201);
  const tt1Id = tt1.data.data.TimetableId;

  // Staff overlap conflict (different class & room, same staff, overlapping 09:30-10:30)
  const staffConflict = await api('/college/academic/timetables', {
    method: 'POST',
    token: tokenA,
    body: { sessionId, classId: class2Id, sectionId: sec2Id, subjectId: sub1Id, staffId: staff1Id, dayOfWeek: 'MONDAY', startTime: '09:30', endTime: '10:30', roomNo: 'R202' },
  });
  assert.equal(staffConflict.status, 409);

  // Room overlap conflict (different class & no staff, same room R101)
  const roomConflict = await api('/college/academic/timetables', {
    method: 'POST',
    token: tokenA,
    body: { sessionId, classId: class2Id, sectionId: sec2Id, subjectId: sub1Id, dayOfWeek: 'MONDAY', startTime: '09:15', endTime: '09:45', roomNo: 'r101' },
  });
  assert.equal(roomConflict.status, 409);

  // Class/Section overlap conflict (same class1/sec1, different room, overlapping)
  const classConflict = await api('/college/academic/timetables', {
    method: 'POST',
    token: tokenA,
    body: { sessionId, classId: class1Id, sectionId: sec1Id, subjectId: sub1Id, dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '10:00', roomNo: 'R999' },
  });
  assert.equal(classConflict.status, 409);

  // Non-overlapping slot succeeds & edit self succeeds
  const tt2 = await api('/college/academic/timetables', {
    method: 'POST',
    token: tokenA,
    body: { sessionId, classId: class1Id, sectionId: sec1Id, subjectId: sub1Id, staffId: staff1Id, dayOfWeek: 'MONDAY', startTime: '10:00', endTime: '11:00', roomNo: 'R101' },
  });
  assert.equal(tt2.status, 201);

  const editSelf = await api(`/college/academic/timetables/${tt1Id}`, {
    method: 'PUT',
    token: tokenA,
    body: { sessionId, classId: class1Id, sectionId: sec1Id, subjectId: sub1Id, staffId: staff1Id, dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '10:00', roomNo: 'R105' },
  });
  assert.equal(editSelf.status, 200);
  assert.equal(editSelf.data.data.RoomNo, 'R105');

  // Edit tt1 to overlap tt2 must fail with 409
  const editConflict = await api(`/college/academic/timetables/${tt1Id}`, {
    method: 'PUT',
    token: tokenA,
    body: { sessionId, classId: class1Id, sectionId: sec1Id, subjectId: sub1Id, staffId: staff1Id, dayOfWeek: 'MONDAY', startTime: '10:30', endTime: '11:30', roomNo: 'R105' },
  });
  assert.equal(editConflict.status, 409);

  // 4. Calendar & Holidays Full CRUD + date validation
  const badCal = await api('/college/academic/calendar', {
    method: 'POST',
    token: tokenA,
    body: { sessionId, title: 'Bad Event', eventType: 'EXAM', startDate: '2026-12-30', endDate: '2026-12-01' },
  });
  assert.equal(badCal.status, 400);

  const calCreate = await api('/college/academic/calendar', {
    method: 'POST',
    token: tokenA,
    body: { sessionId, title: 'Annual Tech Fest', eventType: 'EVENT', startDate: '2026-12-10', endDate: '2026-12-12' },
  });
  assert.equal(calCreate.status, 201);
  const calId = calCreate.data.data.CalendarId;

  assert.equal((await api(`/college/academic/calendar/${calId}`, {
    method: 'PUT',
    token: tokenA,
    body: { sessionId, title: 'Annual Tech Fest Updated', eventType: 'EVENT', startDate: '2026-12-10', endDate: '2026-12-13' },
  })).status, 200);

  // Cross-college delete blocked
  assert.equal((await api(`/college/academic/calendar/${calId}`, { method: 'DELETE', token: tokenB })).status, 404);
  assert.equal((await api(`/college/academic/calendar/${calId}`, { method: 'DELETE', token: tokenA })).status, 200);

  const holCreate = await api('/college/academic/holidays', {
    method: 'POST',
    token: tokenA,
    body: { sessionId, holidayName: 'Founders Day', holidayDate: '2026-12-25' },
  });
  assert.equal(holCreate.status, 201);
  const holId = holCreate.data.data.HolidayId;
  assert.equal((await api(`/college/academic/holidays/${holId}`, {
    method: 'PUT',
    token: tokenA,
    body: { sessionId, holidayName: 'Founders Day Revised', holidayDate: '2026-12-26' },
  })).status, 200);
  assert.equal((await api(`/college/academic/holidays/${holId}`, { method: 'DELETE', token: tokenA })).status, 200);

  // 5. Excel Export & Bulk Import (with duplicates + invalid row)
  const expDepts = await api('/college/academic/export-excel/departments', { token: tokenA });
  assert.equal(expDepts.status, 200);
  assert.equal(expDepts.data.slice(0, 2).toString('ascii'), 'PK');

  const deptXlsx = await buildXlsxBuffer(
    ['DepartmentCode', 'DepartmentName', 'Description'],
    [
      [`CSE${suffix.slice(-2)}`, 'Duplicate CSE', 'Should skip'],
      [`ME${suffix.slice(-2)}`, 'Mechanical Engg', 'Valid row'],
      ['', 'Missing Code', 'Should fail'],
    ]
  );
  const fdDept = new FormData();
  fdDept.append('file', new Blob([deptXlsx], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'depts.xlsx');
  const impDept = await api('/college/academic/bulk-import/departments', { method: 'POST', token: tokenA, body: fdDept });
  assert.equal(impDept.status, 200);
  assert.equal(impDept.data.data.createdCount, 1);
  assert.equal(impDept.data.data.skippedDuplicatesCount, 1);
  assert.equal(impDept.data.data.failedCount, 1);

  const subXlsx = await buildXlsxBuffer(
    ['SubjectCode', 'SubjectName', 'DepartmentCode', 'CourseCode', 'SubjectType', 'Credits'],
    [
      [`DS${suffix.slice(-3)}`, 'Dup DS', `CSE${suffix.slice(-2)}`, `BC${suffix.slice(-3)}`, 'THEORY', 4],
      [`OS${suffix.slice(-3)}`, 'Operating Systems', `CSE${suffix.slice(-2)}`, `BC${suffix.slice(-3)}`, 'BOTH', 5],
    ]
  );
  const fdSub = new FormData();
  fdSub.append('file', new Blob([subXlsx], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'subs.xlsx');
  const impSub = await api('/college/academic/bulk-import/subjects', { method: 'POST', token: tokenA, body: fdSub });
  assert.equal(impSub.status, 200);
  assert.equal(impSub.data.data.createdCount, 1);
  assert.equal(impSub.data.data.skippedDuplicatesCount, 1);

  // 6. HOD Authorized Department Scope
  const hodDepts = await api('/college/academic/departments', { token: hod1Token });
  assert.equal(hodDepts.status, 200);
  assert.equal(hodDepts.data.data.length, 1);
  assert.equal(hodDepts.data.data[0].DepartmentId, dept1Id);

  const hodCrossEdit = await api(`/college/academic/courses/${course2Id}`, {
    method: 'PUT',
    token: hod1Token,
    body: { courseCode: `EC${suffix.slice(-3)}`, courseName: 'Hacked ECE', departmentId: dept2Id },
  });
  assert.equal(hodCrossEdit.status, 403);

  const hodCrossCreate = await api('/college/academic/subjects', {
    method: 'POST',
    token: hod1Token,
    body: { courseId: course2Id, departmentId: dept2Id, subjectCode: `HX${suffix.slice(-2)}`, subjectName: 'Bad' },
  });
  assert.equal(hodCrossCreate.status, 403);

  // 7. Audit History Verified
  const auditRes = await executeQuery(
    `SELECT ActionType FROM dbo.ActivityLogs WHERE CollegeId = @CollegeId AND ModuleCode = N'ACADEMIC'`,
    [{ name: 'CollegeId', type: sql.Int, value: collegeAId }]
  );
  const actions = new Set(auditRes.recordset.map((r) => r.ActionType));
  assert.ok(actions.has('CREATE_ALLOCATION'));
  assert.ok(actions.has('CREATE_TIMETABLE'));
  assert.ok(actions.has('UPDATE_TIMETABLE'));
  assert.ok(actions.has('CREATE_CALENDAR_EVENT'));
  assert.ok(actions.has('UPDATE_CALENDAR_EVENT'));
  assert.ok(actions.has('DELETE_CALENDAR_EVENT'));
  assert.ok(actions.has('CREATE_HOLIDAY'));
  assert.ok(actions.has('BULK_IMPORT_ACADEMIC'));
  assert.ok(actions.has('EXPORT_ACADEMIC_EXCEL'));
});
