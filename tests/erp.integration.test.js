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
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
});

test.after(async () => {
  await emailService.flushPendingEmailTasks();
  emailService.resetTransportForTesting();
  if (server) await new Promise((resolve) => server.close(resolve));
  await closePool();
});

test('End-to-End Multi-College ERP Workflow, Dynamic RBAC & CollegeId Isolation', async () => {
  const suffix = Date.now().toString().slice(-6);
  const codeA = `CLGA${suffix}`;
  const codeB = `CLGB${suffix}`;

  // 1. Health & Super Admin Login
  const health = await api('/health');
  assert.equal(health.status, 200);

  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: { username: 'superadmin', password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!' },
  });
  assert.equal(saLogin.status, 200, `SuperAdmin login failed: ${JSON.stringify(saLogin.data)}`);
  const saToken = saLogin.data.data.accessToken;

  // 2. Super Admin creates two isolated colleges (College A & College B)
  const createA = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: codeA,
      name: `Alpha College ${suffix}`,
      city: 'Pune',
      adminUsername: `adminA_${suffix}`,
      adminFullName: 'Alpha Admin',
      adminPassword: 'Password@123',
    },
  });
  assert.equal(createA.status, 201);
  const collegeAId = createA.data.data.college.CollegeId;

  const createB = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: codeB,
      name: `Beta College ${suffix}`,
      city: 'Delhi',
      adminUsername: `adminB_${suffix}`,
      adminFullName: 'Beta Admin',
      adminPassword: 'Password@123',
    },
  });
  assert.equal(createB.status, 201);

  // 3. Login as College A Admin & College B Admin
  const loginA = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `adminA_${suffix}`, password: 'Password@123' },
  });
  assert.equal(loginA.status, 200);
  const tokenA = loginA.data.data.accessToken;

  const loginB = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeB, username: `adminB_${suffix}`, password: 'Password@123' },
  });
  assert.equal(loginB.status, 200);
  const tokenB = loginB.data.data.accessToken;

  // 4. College A sets up Academic structure (Session, Dept, Course, Class, Section, Subject)
  const sessionRes = await api('/college/academic/sessions', {
    method: 'POST',
    token: tokenA,
    body: { sessionName: `2026-2027-${suffix}`, startDate: '2026-06-01', endDate: '2027-05-31', isCurrent: true },
  });
  assert.equal(sessionRes.status, 201);
  const sessionId = sessionRes.data.data.SessionId;

  const deptRes = await api('/college/academic/departments', {
    method: 'POST',
    token: tokenA,
    body: { departmentCode: 'CS', departmentName: 'Computer Science' },
  });
  assert.equal(deptRes.status, 201);
  const departmentId = deptRes.data.data.DepartmentId;

  const courseRes = await api('/college/academic/courses', {
    method: 'POST',
    token: tokenA,
    body: { courseCode: 'BCA', courseName: 'Bachelor of Computer Applications', departmentId },
  });
  assert.equal(courseRes.status, 201);
  const courseId = courseRes.data.data.CourseId;

  const classRes = await api('/college/academic/classes', {
    method: 'POST',
    token: tokenA,
    body: { courseId, sessionId, className: 'BCA Sem 1', semesterOrYear: 'Sem 1' },
  });
  assert.equal(classRes.status, 201);
  const classId = classRes.data.data.ClassId;

  const secRes = await api('/college/academic/sections', {
    method: 'POST',
    token: tokenA,
    body: { classId, sectionName: 'A', capacity: 60 },
  });
  assert.equal(secRes.status, 201);
  const sectionId = secRes.data.data.SectionId;

  const subRes = await api('/college/academic/subjects', {
    method: 'POST',
    token: tokenA,
    body: { courseId, departmentId, subjectCode: 'CS101', subjectName: 'Database Systems' },
  });
  assert.equal(subRes.status, 201);
  const subjectId = subRes.data.data.SubjectId;

  // 5. Custom Field + Full Enquiry -> Registration -> Admission -> Student Account workflow
  const cfRes = await api('/college/settings/custom-fields', {
    method: 'POST',
    token: tokenA,
    body: { moduleCode: 'ENQUIRY', fieldKey: 'blood_group', fieldLabel: 'Blood Group', fieldType: 'TEXT' },
  });
  assert.equal(cfRes.status, 201);

  const enqRes = await api('/college/enquiries', {
    method: 'POST',
    token: tokenA,
    body: {
      studentName: 'Aarav Sharma',
      mobileNumber: `98765${suffix}`,
      email: `aarav${suffix}@example.com`,
      courseId,
      sessionId,
      customFields: { blood_group: 'O+' },
    },
  });
  assert.equal(enqRes.status, 201);
  const enquiryId = enqRes.data.data.enquiry.EnquiryId;

  const regRes = await api('/college/registrations', {
    method: 'POST',
    token: tokenA,
    body: { enquiryId, courseId, sessionId },
  });
  assert.equal(regRes.status, 201);
  const registrationId = regRes.data.data.RegistrationId;

  const regApprove = await api(`/college/registrations/${registrationId}/decision`, {
    method: 'PATCH',
    token: tokenA,
    body: { approvalStatus: 'APPROVED' },
  });
  assert.equal(regApprove.status, 200);

  const admRes = await api('/college/admissions', {
    method: 'POST',
    token: tokenA,
    body: { registrationId, courseId, departmentId, sessionId, classId, sectionId },
  });
  assert.equal(admRes.status, 201);
  const admissionId = admRes.data.data.AdmissionId;

  const admApprove = await api(`/college/admissions/${admissionId}/decision`, {
    method: 'PATCH',
    token: tokenA,
    body: { approvalStatus: 'APPROVED' },
  });
  assert.equal(admApprove.status, 200);
  const studentId = admApprove.data.data.student.StudentId;
  const studentCreds = admApprove.data.data.generatedCredentials;
  assert.ok(studentId > 0);
  assert.ok(studentCreds.username && studentCreds.temporaryPassword);

  // Verify Admission Letter PDF & Student ID Card PDF
  const letterPdf = await api(`/college/admissions/${admissionId}/letter-pdf`, { token: tokenA });
  assert.equal(letterPdf.status, 200);
  assert.ok(letterPdf.data.subarray(0, 4).toString() === '%PDF');

  const idCardPdf = await api(`/college/admissions/${admissionId}/id-card-pdf`, { token: tokenA });
  assert.equal(idCardPdf.status, 200);
  assert.ok(idCardPdf.data.subarray(0, 4).toString() === '%PDF');

  // 6. Staff creation, allocation, attendance, assignment & exam
  const staffRes = await api('/college/staff', {
    method: 'POST',
    token: tokenA,
    body: { fullName: 'Prof. Meera Verma', departmentId, designation: 'Assistant Professor', userType: 'STAFF' },
  });
  assert.equal(staffRes.status, 201);
  const staffId = staffRes.data.data.staff.StaffId;
  const staffCreds = staffRes.data.data.credentials;

  const allocRes = await api('/college/academic/allocations', {
    method: 'POST',
    token: tokenA,
    body: { staffId, sessionId, classId, sectionId, subjectId },
  });
  assert.equal(allocRes.status, 201);

  const staffLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: staffCreds.username, password: staffCreds.temporaryPassword },
  });
  assert.equal(staffLogin.status, 200);
  const staffToken = staffLogin.data.data.accessToken;

  const markAtt = await api('/staff-panel/attendance', {
    method: 'POST',
    token: staffToken,
    body: {
      sessionId, classId, sectionId, subjectId,
      attendanceDate: '2026-12-17',
      records: [{ studentId, status: 'PRESENT' }],
    },
  });
  assert.equal(markAtt.status, 200);

  const assignRes = await api('/college/assignments', {
    method: 'POST',
    token: staffToken,
    body: {
      sessionId, classId, sectionId, subjectId,
      title: 'ER Diagram Lab',
      dueDate: '2026-12-25T18:00:00Z',
      maxMarks: 20,
    },
  });
  assert.equal(assignRes.status, 201);
  const assignmentId = assignRes.data.data.AssignmentId;

  // Student logs in and submits assignment
  const stuLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: studentCreds.username, password: studentCreds.temporaryPassword },
  });
  assert.equal(stuLogin.status, 200);
  const stuToken = stuLogin.data.data.accessToken;

  const stuDash = await api('/student-panel/dashboard', { token: stuToken });
  assert.equal(stuDash.status, 200);
  assert.equal(stuDash.data.data.profile.StudentId, studentId);

  const submitRes = await api(`/student-panel/assignments/${assignmentId}/submit`, {
    method: 'POST',
    token: stuToken,
    body: { submissionText: 'Completed ER schema' },
  });
  assert.equal(submitRes.status, 201);

  // Exam & Marksheet PDF
  const examRes = await api('/college/examinations', {
    method: 'POST',
    token: tokenA,
    body: {
      sessionId, classId, subjectId,
      examName: 'Mid Term',
      examType: 'INTERNAL',
      examDate: '2026-12-20',
      maxMarks: 100,
      passingMarks: 40,
    },
  });
  assert.equal(examRes.status, 201);
  const examId = examRes.data.data.ExaminationId;

  const marksRes = await api(`/college/examinations/${examId}/marks`, {
    method: 'POST',
    token: tokenA,
    body: { entries: [{ studentId, marksObtained: 88 }] },
  });
  assert.equal(marksRes.status, 200);

  const marksheetPdf = await api('/student-panel/marksheet/pdf', { token: stuToken });
  assert.equal(marksheetPdf.status, 200);
  assert.ok(marksheetPdf.data.subarray(0, 4).toString() === '%PDF');

  // Excel report export
  const excelRep = await api('/college/reports/students?format=excel', { token: tokenA });
  assert.equal(excelRep.status, 200);

  // 7. STRICT COLLEGE_ID ISOLATION & SECURITY CHECKS
  // 7a. College B Admin cannot read College A's Enquiry or Student
  const crossEnq = await api(`/college/enquiries/${enquiryId}`, { token: tokenB });
  assert.equal(crossEnq.status, 404);

  const crossStu = await api(`/college/students/${studentId}`, { token: tokenB });
  assert.equal(crossStu.status, 404);

  // 7b. Client-supplied conflicting collegeId is blocked with 403 Forbidden
  const forgedTenant = await api(`/college/students?collegeId=${collegeAId}`, { token: tokenB });
  assert.equal(forgedTenant.status, 403);

  // 7c. Student cannot access College Admin enquiry API
  const stuDenied = await api('/college/enquiries', { token: stuToken });
  assert.equal(stuDenied.status, 403);

  // 7d. Module Gate: disabling ENQUIRY module blocks College A API immediately
  const disableMod = await api(`/super-admin/colleges/${collegeAId}/modules`, {
    method: 'PUT',
    token: saToken,
    body: { modules: [{ moduleCode: 'ENQUIRY', isEnabled: false }] },
  });
  assert.equal(disableMod.status, 200);

  const modBlocked = await api('/college/enquiries', { token: tokenA });
  assert.equal(modBlocked.status, 403);

  // Re-enable ENQUIRY module
  await api(`/super-admin/colleges/${collegeAId}/modules`, {
    method: 'PUT',
    token: saToken,
    body: { modules: [{ moduleCode: 'ENQUIRY', isEnabled: true }] },
  });

  // 8. RBAC CROSS-TENANT & SYSTEM ROLE PROTECTION
  // 8a. College A creates a custom role
  const roleA = await api('/college/rbac/roles', {
    method: 'POST',
    token: tokenA,
    body: { roleCode: `COUNSELLOR_${suffix}`, roleName: 'Counsellor', dataScope: 'COLLEGE' },
  });
  assert.equal(roleA.status, 201);
  const roleAId = roleA.data.data.RoleId;

  // College B cannot read or overwrite College A's custom role permissions or global system role (RoleId=1)
  const crossRoleRead = await api(`/college/rbac/roles/${roleAId}/permissions`, { token: tokenB });
  assert.equal(crossRoleRead.status, 403);

  const crossRoleWrite = await api(`/college/rbac/roles/${roleAId}/permissions`, {
    method: 'PUT',
    token: tokenB,
    body: { permissions: [{ permissionId: 1, isAllowed: true }] },
  });
  assert.equal(crossRoleWrite.status, 403);

  const sysRoleWrite = await api('/college/rbac/roles/1/permissions', {
    method: 'PUT',
    token: tokenB,
    body: { permissions: [{ permissionId: 1, isAllowed: true }] },
  });
  assert.equal(sysRoleWrite.status, 403);

  // College B cannot inject UserPermissions onto College A's student user
  const studentUserId = admApprove.data.data.student.UserId;
  const crossUserOv = await api(`/college/rbac/users/${studentUserId}/permissions`, {
    method: 'PUT',
    token: tokenB,
    body: { overrides: [{ permissionId: 1, effect: 'ALLOW' }] },
  });
  assert.equal(crossUserOv.status, 403);

  // 9. CROSS-COLLEGE FK REFERENCE PROTECTION (Attendance & Marks)
  const crossAtt = await api('/college/attendance/students', {
    method: 'POST',
    token: tokenB,
    body: { attendanceDate: '2026-12-17', records: [{ studentId, status: 'PRESENT' }] },
  });
  assert.equal(crossAtt.status, 403);

  // 10. STAFF ASSIGNED CLASS SCOPE PROTECTION
  const unassignedAtt = await api('/staff-panel/attendance', {
    method: 'POST',
    token: staffToken,
    body: { classId: classId + 9999, attendanceDate: '2026-12-17', records: [{ studentId, status: 'PRESENT' }] },
  });
  assert.equal(unassignedAtt.status, 403);

  // 11. ZOD VALIDATION CHECK
  const badEnq = await api('/college/enquiries', {
    method: 'POST',
    token: tokenA,
    body: { studentName: 'A', mobileNumber: '1' },
  });
  assert.equal(badEnq.status, 400);

  // 12. FILE UPLOAD & COLLEGE-ISOLATED FILE DOWNLOAD
  const form = new FormData();
  form.append('entityType', 'student_docs');
  form.append('file', new Blob(['%PDF-1.4 sample test doc'], { type: 'application/pdf' }), 'sample.pdf');
  const uploadRes = await fetch(`${baseUrl}/files/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}` },
    body: form,
  });
  assert.equal(uploadRes.status, 201);
  const uploadJson = await uploadRes.json();
  const fileId = uploadJson.data.FileId;

  const dlOwn = await api(`/files/${fileId}`, { token: tokenA });
  assert.equal(dlOwn.status, 200);

  const dlCross = await api(`/files/${fileId}`, { token: tokenB });
  assert.equal(dlCross.status, 404);
});
