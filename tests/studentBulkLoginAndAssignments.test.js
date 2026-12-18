const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const nodemailer = require('nodemailer');
const app = require('../src/app');
const { verifyConnection, closePool, sql } = require('../src/database/pool');
const { executeQuery } = require('../src/database/queryExecutor');
const emailService = require('../src/services/email.service');
const studentLoginService = require('../src/services/studentLogin.service');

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
  const data = contentType.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, headers: res.headers };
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

test('Student Bulk Login Management, Forced Password Change, Assignment Eligibility, Submissions, Grading & Isolation (14 scenarios)', async () => {
  const suffix = `${Date.now().toString().slice(-6)}`;

  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: { username: 'superadmin', password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!' },
  });
  assert.equal(saLogin.status, 200);
  const saToken = saLogin.data.data.accessToken;

  // Create College A and College B
  const colA = `SLCA${suffix}`;
  const colB = `SLCB${suffix}`;
  const createColA = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: { collegeCode: colA, name: `Student Login College A ${suffix}`, adminUsername: `slca_${suffix}`, adminFullName: 'Admin A', adminPassword: 'Password@123' },
  });
  assert.equal(createColA.status, 201);
  const collegeAId = createColA.data.data.college.CollegeId;

  const createColB = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: { collegeCode: colB, name: `Student Login College B ${suffix}`, adminUsername: `slcb_${suffix}`, adminFullName: 'Admin B', adminPassword: 'Password@123' },
  });
  assert.equal(createColB.status, 201);
  const collegeBId = createColB.data.data.college.CollegeId;

  const tokenA = (await api('/auth/login', { method: 'POST', body: { collegeCode: colA, username: `slca_${suffix}`, password: 'Password@123' } })).data.data.accessToken;
  const tokenB = (await api('/auth/login', { method: 'POST', body: { collegeCode: colB, username: `slcb_${suffix}`, password: 'Password@123' } })).data.data.accessToken;

  // Setup Academic Masters for College A
  const sessionRes = await api('/college/academic/sessions', {
    method: 'POST',
    token: tokenA,
    body: { sessionName: `2026-2027-${suffix}`, startDate: '2026-07-01', endDate: '2027-05-31', isCurrent: true, isActive: true },
  });
  assert.equal(sessionRes.status, 201);
  const sessionId = sessionRes.data.data.SessionId;

  const deptRes = await api('/college/academic/departments', {
    method: 'POST',
    token: tokenA,
    body: { departmentName: 'Computer Science', departmentCode: `CS${suffix}`, isActive: true },
  });
  assert.equal(deptRes.status, 201);
  const departmentId = deptRes.data.data.DepartmentId;

  const courseRes = await api('/college/academic/courses', {
    method: 'POST',
    token: tokenA,
    body: { courseCode: `BCA${suffix}`, courseName: 'BCA Honors', departmentId, durationYears: 3 },
  });
  assert.equal(courseRes.status, 201);
  const courseId = courseRes.data.data.CourseId;

  const classRes = await api('/college/academic/classes', {
    method: 'POST',
    token: tokenA,
    body: { className: 'BCA Sem 1', classCode: `BCA1_${suffix}`, departmentId, sessionId, courseId, isActive: true },
  });
  assert.equal(classRes.status, 201);
  const classId = classRes.data.data.ClassId;

  const sem1Res = await api('/college/academic/semesters', {
    method: 'POST',
    token: tokenA,
    body: { semesterName: 'Semester 1', semesterNumber: 1, semesterCode: `SEM1_${suffix}`, classId, courseId, sessionId, isActive: true },
  });
  assert.equal(sem1Res.status, 201);
  const semester1Id = sem1Res.data.data.SemesterId;

  const sem2Res = await api('/college/academic/semesters', {
    method: 'POST',
    token: tokenA,
    body: { semesterName: 'Semester 2', semesterNumber: 2, semesterCode: `SEM2_${suffix}`, classId, courseId, sessionId, isActive: true },
  });
  assert.equal(sem2Res.status, 201);
  const semester2Id = sem2Res.data.data.SemesterId;

  const secARes = await api('/college/academic/sections', {
    method: 'POST',
    token: tokenA,
    body: { classId, sectionName: 'A' },
  });
  assert.equal(secARes.status, 201);
  const sectionAId = secARes.data.data.SectionId;

  const secBRes = await api('/college/academic/sections', {
    method: 'POST',
    token: tokenA,
    body: { classId, sectionName: 'B' },
  });
  assert.equal(secBRes.status, 201);
  const sectionBId = secBRes.data.data.SectionId;

  const subj1Res = await api('/college/academic/subjects', {
    method: 'POST',
    token: tokenA,
    body: { subjectCode: `DBMS${suffix}`, subjectName: 'Database Systems', departmentId, courseId, classId, semesterId: semester1Id, subjectType: 'THEORY', credits: 4, maxMarks: 100, passingMarks: 40, isActive: true },
  });
  assert.equal(subj1Res.status, 201);
  const subject1Id = subj1Res.data.data.SubjectId;

  const subj2Res = await api('/college/academic/subjects', {
    method: 'POST',
    token: tokenA,
    body: { subjectCode: `OS${suffix}`, subjectName: 'Operating Systems', departmentId, courseId, classId, semesterId: semester1Id, subjectType: 'THEORY', credits: 4, maxMarks: 100, passingMarks: 40, isActive: true },
  });
  assert.equal(subj2Res.status, 201);
  const subject2Id = subj2Res.data.data.SubjectId;

  // Create unprovisioned students across BATCH-2026-A and BATCH-2026-B
  const batchA = `BATCH-2026-A-${suffix}`;
  const batchB = `BATCH-2026-B-${suffix}`;

  const createStu = async (payload) => {
    const r = await api('/college/students', { method: 'POST', token: tokenA, body: payload });
    assert.equal(r.status, 201);
    assert.equal(r.data.data.UserId, null); // Unprovisioned initially
    return r.data.data;
  };

  const s1 = await createStu({
    studentName: 'Riya Sharma',
    mobileNumber: '9800000001',
    email: `riya.${suffix}@example.com`,
    courseId,
    departmentId,
    sessionId,
    classId,
    semesterId: semester1Id,
    sectionId: sectionAId,
    rollNo: 'R-001',
    admissionBatch: batchA,
  });
  const s2 = await createStu({
    studentName: 'Karan Mehta',
    mobileNumber: '9800000002',
    email: `karan.${suffix}@example.com`,
    courseId,
    departmentId,
    sessionId,
    classId,
    semesterId: semester1Id,
    sectionId: sectionAId,
    rollNo: 'R-002',
    admissionBatch: batchA,
  });
  const s3 = await createStu({
    studentName: 'Neha Verma',
    mobileNumber: '9800000003',
    email: `neha.${suffix}@example.com`,
    courseId,
    departmentId,
    sessionId,
    classId,
    semesterId: semester1Id,
    sectionId: sectionBId,
    rollNo: 'R-003',
    admissionBatch: batchA,
  });
  const s4 = await createStu({
    studentName: 'Arjun Nair',
    mobileNumber: '9800000004',
    email: `arjun.${suffix}@example.com`,
    courseId,
    departmentId,
    sessionId,
    classId,
    semesterId: semester1Id,
    sectionId: sectionAId,
    rollNo: 'R-004',
    admissionBatch: batchB,
  });

  // Scenario 1: Individual student account creation (SELECTED mode)
  const previewSingle = await api('/college/student-logins/preview', {
    method: 'POST',
    token: tokenA,
    body: { mode: 'SELECTED', operationType: 'GENERATE', studentIds: [s1.StudentId] },
  });
  assert.equal(previewSingle.status, 200);
  assert.equal(previewSingle.data.data.eligibleForAction, 1);

  const genSingle = await api('/college/student-logins/bulk-generate', {
    method: 'POST',
    token: tokenA,
    body: { mode: 'SELECTED', studentIds: [s1.StudentId], sendEmails: true },
  });
  assert.equal(genSingle.status, 200);
  assert.equal(genSingle.data.data.createdCount, 1);
  const s1Creds = genSingle.data.data.credentialsReport.find((r) => r.studentId === s1.StudentId);
  assert.ok(s1Creds.username && s1Creds.temporaryPassword);
  assert.equal(s1Creds.collegeCode, colA);

  // Capture s1 original PasswordHash to verify it is NEVER overwritten in subsequent bulk generation
  const s1DbBefore = await executeQuery(
    `SELECT u.UserId, u.PasswordHash, u.MustChangePassword FROM dbo.Students st INNER JOIN dbo.Users u ON u.UserId = st.UserId WHERE st.StudentId = @Id`,
    [{ name: 'Id', type: sql.Int, value: s1.StudentId }]
  );
  const s1OriginalHash = s1DbBefore.recordset[0].PasswordHash;
  assert.ok(s1OriginalHash.startsWith('$2'));
  assert.notEqual(s1OriginalHash, s1Creds.temporaryPassword); // Scenario 6: bcrypt hash only, never plaintext
  assert.equal(Boolean(s1DbBefore.recordset[0].MustChangePassword), true);

  // Scenario 2 & 5: Bulk generation for Batch A -> creates s2, s3; skips s1 without overwriting s1 password!
  const previewBatch = await api('/college/student-logins/preview', {
    method: 'POST',
    token: tokenA,
    body: { mode: 'BATCH', operationType: 'GENERATE', filters: { sessionId, admissionBatch: batchA } },
  });
  assert.equal(previewBatch.status, 200);
  assert.equal(previewBatch.data.data.totalMatched, 3);
  assert.equal(previewBatch.data.data.existingLogins, 1);
  assert.equal(previewBatch.data.data.withoutLogins, 2);

  const genBatch = await api('/college/student-logins/bulk-generate', {
    method: 'POST',
    token: tokenA,
    body: { mode: 'BATCH', filters: { sessionId, admissionBatch: batchA }, sendEmails: true },
  });
  assert.equal(genBatch.status, 200);
  assert.equal(genBatch.data.data.createdCount, 2);
  assert.equal(genBatch.data.data.skippedExistingCount, 1);
  const s1SkippedRow = genBatch.data.data.credentialsReport.find((r) => r.studentId === s1.StudentId);
  assert.equal(s1SkippedRow.status, 'SKIPPED_EXISTING');
  assert.equal(s1SkippedRow.temporaryPassword, null); // Never retrieves existing password!

  const s1DbAfterBatch = await executeQuery(
    `SELECT u.PasswordHash FROM dbo.Students st INNER JOIN dbo.Users u ON u.UserId = st.UserId WHERE st.StudentId = @Id`,
    [{ name: 'Id', type: sql.Int, value: s1.StudentId }]
  );
  assert.equal(s1DbAfterBatch.recordset[0].PasswordHash, s1OriginalHash); // Never overwritten!

  // Scenario 3: Session-wise account generation -> creates s4 (Batch B), skips s1/s2/s3
  const genSession = await api('/college/student-logins/bulk-generate', {
    method: 'POST',
    token: tokenA,
    body: { mode: 'SESSION', filters: { sessionId }, sendEmails: false },
  });
  assert.equal(genSession.status, 200);
  assert.equal(genSession.data.data.createdCount, 1);
  assert.equal(genSession.data.data.skippedExistingCount, 3);
  const s4Creds = genSession.data.data.credentialsReport.find((r) => r.studentId === s4.StudentId);
  assert.equal(s4Creds.status, 'CREATED');

  // Scenario 4: Duplicate account prevention on re-run
  const genSessionAgain = await api('/college/student-logins/bulk-generate', {
    method: 'POST',
    token: tokenA,
    body: { mode: 'SESSION', filters: { sessionId }, sendEmails: false },
  });
  assert.equal(genSessionAgain.status, 200);
  assert.equal(genSessionAgain.data.data.createdCount, 0);
  assert.equal(genSessionAgain.data.data.skippedExistingCount, 4);

  // Verify Excel export endpoint works for College Admin & creates audit log
  const excelRes = await api('/college/student-logins/export-excel', {
    method: 'POST',
    token: tokenA,
    body: { rows: [s4Creds], operationType: 'GENERATE' },
  });
  assert.equal(excelRes.status, 200);
  assert.ok(excelRes.data.byteLength > 500);

  // Scenario 8: Invalid password rejection
  const badLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colA, username: s1Creds.username, password: 'WrongPassword@999' },
  });
  assert.equal(badLogin.status, 401);

  // Scenario 7 & 6: Student login with correct credentials + forced password change workflow
  const s1Login = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colA, username: s1Creds.username, password: s1Creds.temporaryPassword },
  });
  assert.equal(s1Login.status, 200);
  assert.equal(s1Login.data.data.user.mustChangePassword, true);
  assert.equal(s1Login.data.data.user.studentId, s1.StudentId);
  const s1Token = s1Login.data.data.accessToken;

  const changePwdRes = await api('/auth/change-password', {
    method: 'POST',
    token: s1Token,
    body: { currentPassword: s1Creds.temporaryPassword, newPassword: 'StudentNew@2026!' },
  });
  assert.equal(changePwdRes.status, 200);

  const s1ReLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colA, username: s1Creds.username, password: 'StudentNew@2026!' },
  });
  assert.equal(s1ReLogin.status, 200);
  assert.equal(s1ReLogin.data.data.user.mustChangePassword, false);
  const s1FreshToken = s1ReLogin.data.data.accessToken;

  const s2Creds = genBatch.data.data.credentialsReport.find((r) => r.studentId === s2.StudentId);
  const s3Creds = genBatch.data.data.credentialsReport.find((r) => r.studentId === s3.StudentId);
  const s2Token = (await api('/auth/login', { method: 'POST', body: { collegeCode: colA, username: s2Creds.username, password: s2Creds.temporaryPassword } })).data.data.accessToken;
  const s3Token = (await api('/auth/login', { method: 'POST', body: { collegeCode: colA, username: s3Creds.username, password: s3Creds.temporaryPassword } })).data.data.accessToken;

  // Scenario 9: Cross-college isolation
  const crossLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colB, username: s1Creds.username, password: 'StudentNew@2026!' },
  });
  assert.equal(crossLogin.status, 401);

  const crossAdminPreview = await api('/college/student-logins/preview', {
    method: 'POST',
    token: tokenB,
    body: { mode: 'SELECTED', operationType: 'GENERATE', studentIds: [s1.StudentId, s2.StudentId] },
  });
  assert.equal(crossAdminPreview.status, 200);
  assert.equal(crossAdminPreview.data.data.totalMatched, 0); // College B sees 0 of College A's students!

  const studentForbiddenExport = await api('/college/student-logins/export-excel', {
    method: 'POST',
    token: s1FreshToken,
    body: { rows: [s1Creds] },
  });
  assert.equal(studentForbiddenExport.status, 403);

  // Test batch password reset resets students in Batch B and forces MustChangePassword = 1
  const resetBatchB = await api('/college/student-logins/bulk-reset', {
    method: 'POST',
    token: tokenA,
    body: { mode: 'BATCH', filters: { admissionBatch: batchB }, sendEmails: true },
  });
  assert.equal(resetBatchB.status, 200);
  assert.equal(resetBatchB.data.data.resetCount, 1);
  const s4ResetRow = resetBatchB.data.data.credentialsReport.find((r) => r.studentId === s4.StudentId);
  const s4LoginNew = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colA, username: s4ResetRow.username, password: s4ResetRow.temporaryPassword },
  });
  assert.equal(s4LoginNew.status, 200);
  assert.equal(s4LoginNew.data.data.user.mustChangePassword, true);

  // Setup Teacher 1 (assigned to classId + subject1Id) and Teacher 2 (assigned to classId + subject2Id only)
  const t1Res = await api('/college/staff', {
    method: 'POST',
    token: tokenA,
    body: { fullName: 'Prof. Teacher One', departmentId, designation: 'Lecturer', email: `t1.${suffix}@example.com`, userType: 'STAFF' },
  });
  assert.equal(t1Res.status, 201);
  const t1Id = t1Res.data.data.staff.StaffId;
  const t1Token = (await api('/auth/login', { method: 'POST', body: { collegeCode: colA, username: t1Res.data.data.credentials.username, password: t1Res.data.data.credentials.temporaryPassword } })).data.data.accessToken;

  const t2Res = await api('/college/staff', {
    method: 'POST',
    token: tokenA,
    body: { fullName: 'Prof. Teacher Two', departmentId, designation: 'Lecturer', email: `t2.${suffix}@example.com`, userType: 'STAFF' },
  });
  assert.equal(t2Res.status, 201);
  const t2Id = t2Res.data.data.staff.StaffId;
  const t2Token = (await api('/auth/login', { method: 'POST', body: { collegeCode: colA, username: t2Res.data.data.credentials.username, password: t2Res.data.data.credentials.temporaryPassword } })).data.data.accessToken;

  await api('/college/academic/allocations', {
    method: 'POST',
    token: tokenA,
    body: { staffId: t1Id, sessionId, classId, sectionId: sectionAId, subjectId: subject1Id },
  });
  await api('/college/academic/allocations', {
    method: 'POST',
    token: tokenA,
    body: { staffId: t2Id, sessionId, classId, sectionId: sectionBId, subjectId: subject2Id },
  });

  // Scenario 10: Student sees only their eligible assignments (Session, Class, Section, Semester, TargetStudentId)
  const a1Res = await api('/college/assignments', {
    method: 'POST',
    token: t1Token,
    body: {
      sessionId,
      classId,
      semesterId: semester1Id,
      sectionId: sectionAId,
      subjectId: subject1Id,
      title: 'DBMS Normalization Lab',
      description: 'Normalize schema up to 3NF',
      dueDate: '2099-12-31T23:59:00Z',
      maxMarks: 25,
    },
  });
  assert.equal(a1Res.status, 201);
  const a1Id = a1Res.data.data.AssignmentId;

  // Assignment in Semester 2 -> s1 (Semester 1) must NOT see this
  const aSem2Res = await api('/college/assignments', {
    method: 'POST',
    token: tokenA,
    body: {
      sessionId,
      classId,
      semesterId: semester2Id,
      sectionId: sectionAId,
      subjectId: subject1Id,
      title: 'Sem 2 Exclusive Assignment',
      dueDate: '2099-12-31T23:59:00Z',
      maxMarks: 20,
    },
  });
  assert.equal(aSem2Res.status, 201);

  // TargetStudentId assignment for s1 only -> s2 (same section A) must NOT see it
  const aTargetedRes = await api('/college/assignments', {
    method: 'POST',
    token: tokenA,
    body: {
      sessionId,
      classId,
      semesterId: semester1Id,
      sectionId: sectionAId,
      subjectId: subject1Id,
      targetStudentId: s1.StudentId,
      title: 'Remedial Task for Riya',
      dueDate: '2099-12-31T23:59:00Z',
      maxMarks: 10,
    },
  });
  assert.equal(aTargetedRes.status, 201);

  // Expired assignment -> cannot submit past deadline
  const aExpiredRes = await api('/college/assignments', {
    method: 'POST',
    token: t1Token,
    body: {
      sessionId,
      classId,
      semesterId: semester1Id,
      sectionId: sectionAId,
      subjectId: subject1Id,
      title: 'Expired Lab',
      dueDate: '2020-01-01T00:00:00Z',
      maxMarks: 10,
    },
  });
  assert.equal(aExpiredRes.status, 201);

  const s1Assignments = await api('/student-panel/assignments', { token: s1FreshToken });
  assert.equal(s1Assignments.status, 200);
  const s1Titles = s1Assignments.data.data.map((a) => a.Title);
  assert.ok(s1Titles.includes('DBMS Normalization Lab'));
  assert.ok(s1Titles.includes('Remedial Task for Riya'));
  assert.ok(!s1Titles.includes('Sem 2 Exclusive Assignment'));

  const s2Assignments = await api('/student-panel/assignments', { token: s2Token });
  const s2Titles = s2Assignments.data.data.map((a) => a.Title);
  assert.ok(s2Titles.includes('DBMS Normalization Lab'));
  assert.ok(!s2Titles.includes('Remedial Task for Riya'));

  const s3Assignments = await api('/student-panel/assignments', { token: s3Token }); // Section B!
  assert.equal(s3Assignments.data.data.length, 0);

  // Scenario 11: Student file upload + assignment submission before deadline (and deadline block + cross-section block)
  const fd = new FormData();
  fd.append('file', new Blob(['%PDF-1.4 My 3NF solution'], { type: 'application/pdf' }), 'solution.pdf');
  fd.append('entityType', 'assignment_submission');
  const uploadRes = await fetch(`${baseUrl}/files/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${s1FreshToken}` },
    body: fd,
  });
  assert.equal(uploadRes.status, 201);
  const uploadedFileId = (await uploadRes.json()).data.FileId;

  const submitOk = await api(`/student-panel/assignments/${a1Id}/submit`, {
    method: 'POST',
    token: s1FreshToken,
    body: { submissionText: 'Attached 3NF diagrams', attachmentFileId: uploadedFileId },
  });
  assert.equal(submitOk.status, 201);
  const submissionId = submitOk.data.data.SubmissionId;

  const submitLate = await api(`/student-panel/assignments/${aExpiredRes.data.data.AssignmentId}/submit`, {
    method: 'POST',
    token: s1FreshToken,
    body: { submissionText: 'Late attempt' },
  });
  assert.equal(submitLate.status, 400);

  const submitIneligible = await api(`/student-panel/assignments/${a1Id}/submit`, {
    method: 'POST',
    token: s3Token, // Section B student cannot submit Section A assignment!
    body: { submissionText: 'Sneak in' },
  });
  assert.equal(submitIneligible.status, 403);

  // Scenario 12: Teacher 2 (unassigned class/subject) cannot view or grade Teacher 1's submissions; Teacher 1 can!
  const unauthSubs = await api(`/college/assignments/${a1Id}/submissions`, { token: t2Token });
  assert.equal(unauthSubs.status, 403);

  const authSubs = await api(`/college/assignments/${a1Id}/submissions`, { token: t1Token });
  assert.equal(authSubs.status, 200);
  assert.equal(authSubs.data.data.length, 1);
  assert.equal(authSubs.data.data[0].SubmissionFileId, uploadedFileId);

  const unauthGrade = await api(`/college/assignments/submissions/${submissionId}/grade`, {
    method: 'PATCH',
    token: t2Token,
    body: { marksObtained: 22, grade: 'A+', teacherFeedback: 'Hijack' },
  });
  assert.equal(unauthGrade.status, 403);

  const authGrade = await api(`/college/assignments/submissions/${submissionId}/grade`, {
    method: 'PATCH',
    token: t1Token,
    body: { marksObtained: 23, grade: 'A+', teacherFeedback: 'Clear 3NF normalization' },
  });
  assert.equal(authGrade.status, 200);

  const s1AfterGrade = await api('/student-panel/assignments', { token: s1FreshToken });
  const gradedRow = s1AfterGrade.data.data.find((a) => a.AssignmentId === a1Id);
  assert.equal(gradedRow.SubmissionStatus, 'CHECKED');
  assert.equal(Number(gradedRow.MarksObtained), 23);
  assert.equal(gradedRow.Grade, 'A+');
  assert.equal(gradedRow.TeacherFeedback, 'Clear 3NF normalization');

  // Scenario 13: Verify EmailLogs recorded real email statuses honestly (via mock jsonTransport) and failures do not crash ERP
  await emailService.flushPendingEmailTasks();
  const emailLogRes = await executeQuery(
    `SELECT TemplateCode, Status FROM dbo.EmailLogs WHERE CollegeId = @CollegeId`,
    [{ name: 'CollegeId', type: sql.Int, value: collegeAId }]
  );
  const templatesSent = emailLogRes.recordset.map((r) => r.TemplateCode);
  assert.ok(templatesSent.includes('STUDENT_ACCOUNT_CREDENTIALS'));
  assert.ok(templatesSent.includes('PASSWORD_RESET'));
  assert.ok(templatesSent.includes('ASSIGNMENT_NOTIFICATION'));

  // Test honest failure logging when SMTP transport fails
  emailService.setTransportForTesting({
    async verify() { return true; },
    async sendMail() { throw new Error('550 Test simulated SMTP failure'); },
  });
  const s2ResetFailEmail = await api('/college/student-logins/bulk-reset', {
    method: 'POST',
    token: tokenA,
    body: { mode: 'SELECTED', studentIds: [s2.StudentId], sendEmails: true },
  });
  assert.equal(s2ResetFailEmail.status, 200); // Bulk reset still succeeds!
  await emailService.flushPendingEmailTasks();
  const failedEmailLogs = await executeQuery(
    `SELECT TOP 1 Status, ErrorMessage FROM dbo.EmailLogs WHERE CollegeId = @CollegeId AND Status = N'FAILED' ORDER BY EmailLogId DESC`,
    [{ name: 'CollegeId', type: sql.Int, value: collegeAId }]
  );
  assert.equal(failedEmailLogs.recordset.length, 1);

  // Restore healthy mock transport for next assertions
  emailService.setTransportForTesting(nodemailer.createTransport({ jsonTransport: true }));

  // Scenario 14: Partial chunk failure + safe idempotent retry without duplicates
  const batchRetry = `BATCH-RETRY-${suffix}`;
  const r1 = await createStu({ studentName: 'Retry One', mobileNumber: '9800000011', courseId, sessionId, admissionBatch: batchRetry });
  const r2 = await createStu({ studentName: 'Retry Two', mobileNumber: '9800000012', courseId, sessionId, admissionBatch: batchRetry });
  const r3 = await createStu({ studentName: 'Retry Three', mobileNumber: '9800000013', courseId, sessionId, admissionBatch: batchRetry });

  const partialRes = await studentLoginService.bulkGenerateLogins(
    collegeAId,
    { mode: 'BATCH', filters: { admissionBatch: batchRetry }, sendEmails: false },
    { userId: 1 },
    {
      chunkSize: 2,
      beforeStudentProvision: async (stu) => {
        if (stu.StudentId === r2.StudentId) {
          throw new Error('Simulated persistent failure for r2');
        }
      },
    }
  );
  assert.equal(partialRes.createdCount, 2); // r1 and r3 committed!
  assert.equal(partialRes.failedCount, 1);  // r2 isolated as failure!
  assert.deepEqual(partialRes.failedStudentIds, [r2.StudentId]);

  const retryRes = await studentLoginService.bulkGenerateLogins(
    collegeAId,
    { mode: 'SELECTED', studentIds: partialRes.failedStudentIds, sendEmails: false },
    { userId: 1 }
  );
  assert.equal(retryRes.createdCount, 1);
  assert.equal(retryRes.failedCount, 0);

  // Verify total users linked to r1, r2, r3 = exactly 3 with zero duplicates
  const retryVerify = await executeQuery(
    `SELECT s.StudentId, s.UserId FROM dbo.Students s WHERE s.CollegeId = @CollegeId AND s.AdmissionBatch = @Batch AND s.IsDeleted = 0`,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeAId },
      { name: 'Batch', type: sql.NVarChar(50), value: batchRetry },
    ]
  );
  assert.equal(retryVerify.recordset.length, 3);
  assert.ok(retryVerify.recordset.every((row) => row.UserId !== null));
});
