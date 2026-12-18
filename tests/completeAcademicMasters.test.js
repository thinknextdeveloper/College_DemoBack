const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const nodemailer = require('nodemailer');
const app = require('../src/app');
const { verifyConnection, closePool, sql } = require('../src/database/pool');
const { executeQuery } = require('../src/database/queryExecutor');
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
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.arrayBuffer();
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

test('Complete 33 Academic Masters CRUD, Duplicate Guard, Safe Delete, Batch Management, Allocations, Module Integrations & CollegeId Isolation', async () => {
  const suffix = Date.now().toString().slice(-6);

  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: { username: 'superadmin', password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!' },
  });
  assert.equal(saLogin.status, 200);
  const saToken = saLogin.data.data.accessToken;

  // Create isolated College A and College B
  const colA = `AMCA${suffix}`;
  const colB = `AMCB${suffix}`;
  const resA = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: { collegeCode: colA, name: `Masters College A ${suffix}`, adminUsername: `amca_${suffix}`, adminFullName: 'Admin A', adminPassword: 'Password@123' },
  });
  assert.equal(resA.status, 201);
  const collegeAId = resA.data.data.college.CollegeId;

  const resB = await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: { collegeCode: colB, name: `Masters College B ${suffix}`, adminUsername: `amcb_${suffix}`, adminFullName: 'Admin B', adminPassword: 'Password@123' },
  });
  assert.equal(resB.status, 201);

  const tokenA = (await api('/auth/login', { method: 'POST', body: { collegeCode: colA, username: `amca_${suffix}`, password: 'Password@123' } })).data.data.accessToken;
  const tokenB = (await api('/auth/login', { method: 'POST', body: { collegeCode: colB, username: `amcb_${suffix}`, password: 'Password@123' } })).data.data.accessToken;

  // Catalog check (26 registry masters + 7 bespoke = 33)
  const catRes = await api('/college/academic/masters-catalog', { token: tokenA });
  assert.equal(catRes.status, 200);
  assert.equal(catRes.data.data.length, 26);

  // 1. Academic Sessions (1) & Other Session for negative hierarchy check
  const ses1 = (await api('/college/academic/sessions', {
    method: 'POST', token: tokenA,
    body: { sessionName: `2026-2027-${suffix}`, startDate: '2026-07-01', endDate: '2027-06-30', isCurrent: true, isActive: true },
  })).data.data;
  const ses2 = (await api('/college/academic/sessions', {
    method: 'POST', token: tokenA,
    body: { sessionName: `2027-2028-${suffix}`, startDate: '2027-07-01', endDate: '2028-06-30', isCurrent: false, isActive: true },
  })).data.data;

  // 2. Academic Regulations (11) & Shifts (12)
  const regRes = await api('/college/academic/masters/regulations', {
    method: 'POST', token: tokenA,
    body: { regulationCode: `R26_${suffix}`, regulationName: 'NEP 2026 Regulation', effectiveFromYear: 2026, minAttendancePct: 75 },
  });
  assert.equal(regRes.status, 201);
  const regId = regRes.data.data.RegulationId;

  // Duplicate code blocked (409)
  const dupReg = await api('/college/academic/masters/regulations', {
    method: 'POST', token: tokenA,
    body: { regulationCode: `R26_${suffix}`, regulationName: 'Duplicate' },
  });
  assert.equal(dupReg.status, 409);

  // Update, Toggle Status, and Safe Delete on temporary shift
  const shiftRes = await api('/college/academic/masters/shifts', {
    method: 'POST', token: tokenA,
    body: { shiftCode: `MORN_${suffix}`, shiftName: 'Morning Shift', startTime: '08:00', endTime: '13:30' },
  });
  assert.equal(shiftRes.status, 201);
  const shiftId = shiftRes.data.data.ShiftId;
  const shiftUpd = await api(`/college/academic/masters/shifts/${shiftId}`, {
    method: 'PUT', token: tokenA,
    body: { shiftCode: `MORN_${suffix}`, shiftName: 'Morning Shift Updated', startTime: '08:30', endTime: '14:00' },
  });
  assert.equal(shiftUpd.status, 200);
  const shiftToggle = await api(`/college/academic/masters/shifts/${shiftId}/status`, {
    method: 'PATCH', token: tokenA, body: { isActive: false },
  });
  assert.equal(shiftToggle.status, 200);
  assert.equal(shiftToggle.data.data.IsActive, false);
  await api(`/college/academic/masters/shifts/${shiftId}/status`, {
    method: 'PATCH', token: tokenA, body: { isActive: true },
  });

  // 3. Departments (2), Courses (3 - upgraded CRUD/SafeDelete), Specializations (4)
  const deptRes = await api('/college/academic/departments', {
    method: 'POST', token: tokenA,
    body: { departmentCode: `CS_${suffix}`, departmentName: 'Computer Science' },
  });
  assert.equal(deptRes.status, 201);
  const deptId = deptRes.data.data.DepartmentId;

  const crsRes = await api('/college/academic/courses', {
    method: 'POST', token: tokenA,
    body: { courseCode: `BCA_${suffix}`, courseName: 'BCA', departmentId: deptId, durationYears: 3, totalSemesters: 6 },
  });
  assert.equal(crsRes.status, 201);
  const courseId = crsRes.data.data.CourseId;
  const crsUpd = await api(`/college/academic/courses/${courseId}`, {
    method: 'PUT', token: tokenA,
    body: { courseCode: `BCA_${suffix}`, courseName: 'Bachelor of Computer Applications', departmentId: deptId, durationYears: 3, totalSemesters: 6 },
  });
  assert.equal(crsUpd.status, 200);

  const crsAlt = (await api('/college/academic/courses', {
    method: 'POST', token: tokenA,
    body: { courseCode: `BBA_${suffix}`, courseName: 'BBA', departmentId: deptId },
  })).data.data;

  const specRes = await api('/college/academic/masters/specializations', {
    method: 'POST', token: tokenA,
    body: { specializationCode: `AI_${suffix}`, specializationName: 'Artificial Intelligence', departmentId: deptId, courseId },
  });
  assert.equal(specRes.status, 201);
  const specId = specRes.data.data.SpecializationId;

  // 4. Classes (5)
  const clsRes = await api('/college/academic/classes', {
    method: 'POST', token: tokenA,
    body: { className: 'BCA Year 1', classCode: `BCA1_${suffix}`, departmentId: deptId, courseId, sessionId: ses1.SessionId, specializationId: specId, regulationId: regId, shiftId },
  });
  assert.equal(clsRes.status, 201);
  const classId = clsRes.data.data.ClassId;

  // 5. Faculty & Staff Masters (13-17) + Staff Creation integrated with Designations, FacultyTypes, FacultyCategories
  const desgId = (await api('/college/academic/masters/designations', {
    method: 'POST', token: tokenA,
    body: { designationCode: `AP_${suffix}`, designationName: 'Assistant Professor', hierarchyLevel: 3 },
  })).data.data.DesignationId;
  const fTypeId = (await api('/college/academic/masters/faculty-types', {
    method: 'POST', token: tokenA,
    body: { typeCode: `PERM_${suffix}`, typeName: 'Permanent' },
  })).data.data.FacultyTypeId;
  const fCatId = (await api('/college/academic/masters/faculty-categories', {
    method: 'POST', token: tokenA,
    body: { categoryCode: `TEACH_${suffix}`, categoryName: 'Teaching' },
  })).data.data.FacultyCategoryId;

  const staffRes = await api('/college/staff', {
    method: 'POST', token: tokenA,
    body: {
      fullName: 'Dr. Kavita Rao',
      departmentId: deptId,
      designationId: desgId,
      facultyTypeId: fTypeId,
      facultyCategoryId: fCatId,
      designation: 'Assistant Professor',
      email: `kavita.${suffix}@example.com`,
      userType: 'STAFF',
    },
  });
  assert.equal(staffRes.status, 201);
  const staffId = staffRes.data.data.staff.StaffId;
  const staffUserId = staffRes.data.data.staff.UserId;
  const staffToken = (await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: colA, username: staffRes.data.data.credentials.username, password: staffRes.data.data.credentials.temporaryPassword },
  })).data.data.accessToken;

  // HOD Assignment (17) -> verifies sync to Departments.HodUserId
  const hodAssignRes = await api('/college/academic/masters/hod-assignments', {
    method: 'POST', token: tokenA,
    body: { assignmentCode: `HOD_${suffix}`, departmentId: deptId, staffId, userId: staffUserId, sessionId: ses1.SessionId },
  });
  assert.equal(hodAssignRes.status, 201);
  const deptsAfterHod = (await api('/college/academic/departments', { token: tokenA })).data.data;
  assert.equal(deptsAfterHod.find((d) => d.DepartmentId === deptId).HodUserId, staffUserId);

  // 6. Special Requirement: Batch Management (6) -> 2026-2029 / BCA-2026
  const batchRes = await api('/college/academic/masters/batches', {
    method: 'POST', token: tokenA,
    body: {
      batchName: `2026-2029-${suffix}`,
      batchCode: `BCA-2026-${suffix}`,
      departmentId: deptId,
      courseId,
      specializationId: specId,
      sessionId: ses1.SessionId,
      startYear: 2026,
      endYear: 2029,
      classId,
      regulationId: regId,
      coordinatorStaffId: staffId,
    },
  });
  assert.equal(batchRes.status, 201);
  const batchId = batchRes.data.data.BatchId;

  // 7. Semesters (7) & Sections (8) & Subjects (9) & Curriculums (10)
  const semRes = await api('/college/academic/semesters', {
    method: 'POST', token: tokenA,
    body: { semesterName: 'Semester 1', semesterNumber: 1, semesterCode: `S1_${suffix}`, courseId, classId, sessionId: ses1.SessionId, batchId },
  });
  assert.equal(semRes.status, 201);
  const semesterId = semRes.data.data.SemesterId;

  const secRes = await api('/college/academic/sections', {
    method: 'POST', token: tokenA,
    body: { classId, batchId, sectionName: 'A', capacity: 60, classTeacherStaffId: staffId },
  });
  assert.equal(secRes.status, 201);
  const sectionId = secRes.data.data.SectionId;

  // Class Coordinator (16)
  const ccRes = await api('/college/academic/masters/class-coordinators', {
    method: 'POST', token: tokenA,
    body: { coordinatorCode: `CC_${suffix}`, sessionId: ses1.SessionId, departmentId: deptId, courseId, batchId, classId, semesterId, sectionId, staffId, roleType: 'CLASS_COORDINATOR' },
  });
  assert.equal(ccRes.status, 201);

  const subRes = await api('/college/academic/subjects', {
    method: 'POST', token: tokenA,
    body: { subjectCode: `CS101_${suffix}`, subjectName: 'Programming in C', departmentId: deptId, courseId, classId, semesterId, specializationId: specId, regulationId: regId, subjectType: 'THEORY', credits: 4, maxMarks: 100, passingMarks: 40 },
  });
  assert.equal(subRes.status, 201);
  const subjectId = subRes.data.data.SubjectId;

  const curRes = await api('/college/academic/masters/curriculums', {
    method: 'POST', token: tokenA,
    body: { curriculumCode: `CUR_${suffix}`, title: 'C Programming Syllabus 2026', courseId, specializationId: specId, regulationId: regId, semesterId, subjectId, academicYear: '2026-2027', credits: 4, syllabusContent: 'Pointers, Structs, File I/O' },
  });
  assert.equal(curRes.status, 201);

  // 8. Student Masters (18-22)
  const admTypeId = (await api('/college/academic/masters/admission-types', { method: 'POST', token: tokenA, body: { typeCode: `REG_${suffix}`, typeName: 'Regular' } })).data.data.AdmissionTypeId;
  const stuCatId = (await api('/college/academic/masters/student-categories', { method: 'POST', token: tokenA, body: { categoryCode: `GEN_${suffix}`, categoryName: 'General' } })).data.data.StudentCategoryId;
  assert.equal((await api('/college/academic/masters/student-statuses', { method: 'POST', token: tokenA, body: { statusCode: `ACT_${suffix}`, statusName: 'Active' } })).status, 201);
  assert.equal((await api('/college/academic/masters/document-types', { method: 'POST', token: tokenA, body: { docTypeCode: `TC_${suffix}`, docTypeName: 'Transfer Certificate', applicableTo: 'STUDENT', isMandatory: true } })).status, 201);
  const houseId = (await api('/college/academic/masters/student-houses', { method: 'POST', token: tokenA, body: { houseCode: `RED_${suffix}`, houseName: 'Ruby House', colorHex: '#DC2626' } })).data.data.HouseId;

  // 9. Timetable Masters (23-28) & Timetable Schedule integration
  const wdId = (await api('/college/academic/masters/working-days', { method: 'POST', token: tokenA, body: { dayCode: `MON_${suffix}`, dayName: 'Monday', dayOrder: 1, isWorking: true } })).data.data.WorkingDayId;
  const lpId = (await api('/college/academic/masters/lecture-periods', { method: 'POST', token: tokenA, body: { periodCode: `P1_${suffix}`, periodName: 'Period 1', periodOrder: 1, durationMinutes: 60 } })).data.data.PeriodId;
  const tsId = (await api('/college/academic/masters/time-slots', { method: 'POST', token: tokenA, body: { slotCode: `TS1_${suffix}`, slotLabel: '09:00 - 10:00', shiftId, periodId: lpId, startTime: '09:00', endTime: '10:00' } })).data.data.TimeSlotId;
  const bldId = (await api('/college/academic/masters/buildings', { method: 'POST', token: tokenA, body: { buildingCode: `BLKA_${suffix}`, buildingName: 'Block A', floorsCount: 3 } })).data.data.BuildingId;
  const roomId = (await api('/college/academic/masters/classrooms', { method: 'POST', token: tokenA, body: { roomCode: `R101_${suffix}`, roomName: 'Room 101', buildingId: bldId, floorNo: '1st', capacity: 60, hasProjector: true } })).data.data.ClassroomId;
  const labId = (await api('/college/academic/masters/laboratories', { method: 'POST', token: tokenA, body: { labCode: `LAB1_${suffix}`, labName: 'CS Lab 1', departmentId: deptId, buildingId: bldId, capacity: 30 } })).data.data.LabId;

  const ttRes = await api('/college/academic/timetables', {
    method: 'POST', token: tokenA,
    body: { sessionId: ses1.SessionId, batchId, classId, semesterId, sectionId, subjectId, staffId, workingDayId: wdId, timeSlotId: tsId, classroomId: roomId, dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '10:00', roomNo: 'R101' },
  });
  assert.equal(ttRes.status, 201);

  // 10. Examination Masters (29-33)
  const examTypeId = (await api('/college/academic/masters/exam-types', { method: 'POST', token: tokenA, body: { examTypeCode: `MID_${suffix}`, examTypeName: 'Mid Term', weightagePct: 30 } })).data.data.ExamTypeId;
  const gradRes = await api('/college/academic/masters/grading-systems', {
    method: 'POST', token: tokenA,
    body: { systemName: 'Custom O-Grade Scale', gradeCode: `O_${suffix}`, minPct: 85, maxPct: 100, gradePoint: 10, remarks: 'Outstanding' },
  });
  assert.equal(gradRes.status, 201);
  const gradingId = gradRes.data.data.GradingId;
  assert.equal((await api('/college/academic/masters/marks-distributions', { method: 'POST', token: tokenA, body: { distributionCode: `MD_${suffix}`, distributionName: '30-70 Split', subjectId, examTypeId, internalMax: 30, externalMax: 70, practicalMax: 0, totalMax: 100 } })).status, 201);
  assert.equal((await api('/college/academic/masters/result-rules', { method: 'POST', token: tokenA, body: { ruleCode: `RR_${suffix}`, ruleName: 'CGPA Rule', regulationId: regId, courseId, calculationMethod: 'PERCENTAGE_AND_CGPA', graceMarksMax: 2 } })).status, 201);
  const passCritId = (await api('/college/academic/masters/passing-criteria', { method: 'POST', token: tokenA, body: { criteriaCode: `PC_${suffix}`, criteriaName: '40% Minimum', courseId, subjectType: 'ALL', minAggregatePct: 40, minAttendancePct: 75 } })).data.data.PassingCriteriaId;

  // 11. Invalid hierarchy validation: Batch linked to ses1+courseId cannot be attached to ses2 or crsAlt!
  const invalidBatchAdm = await api('/college/admissions', {
    method: 'POST', token: tokenA,
    body: { studentName: 'Mismatch Student', mobileNumber: '9911001100', courseId: crsAlt.CourseId, sessionId: ses1.SessionId, batchId },
  });
  assert.equal(invalidBatchAdm.status, 400);

  // Valid Admission integrated with all masters -> Approve -> Verify Student & Batch Directory & Reports & Bulk Login
  const admRes = await api('/college/admissions', {
    method: 'POST', token: tokenA,
    body: {
      studentName: 'Anya Singh',
      mobileNumber: '9911223344',
      email: `anya.${suffix}@example.com`,
      courseId,
      departmentId: deptId,
      sessionId: ses1.SessionId,
      batchId,
      classId,
      semesterId,
      sectionId,
      specializationId: specId,
      admissionTypeId: admTypeId,
      studentCategoryId: stuCatId,
      houseId,
      shiftId,
    },
  });
  assert.equal(admRes.status, 201);
  const admissionId = admRes.data.data.AdmissionId;

  const approveRes = await api(`/college/admissions/${admissionId}/decision`, {
    method: 'PATCH', token: tokenA, body: { approvalStatus: 'APPROVED' },
  });
  assert.equal(approveRes.status, 200);
  const student1Id = approveRes.data.data.student.StudentId;
  assert.equal(approveRes.data.data.student.BatchId, batchId);
  assert.equal(approveRes.data.data.student.HouseId, houseId);

  // Direct batch student (unprovisioned) + Batch-wise Login Generation
  const batchStuRes = await api('/college/students', {
    method: 'POST', token: tokenA,
    body: { studentName: 'Kabir Batch', mobileNumber: '9911223355', email: `kabir.${suffix}@example.com`, courseId, departmentId: deptId, sessionId: ses1.SessionId, batchId, classId, semesterId, sectionId, rollNo: 'BCA-202' },
  });
  assert.equal(batchStuRes.status, 201);
  const student2Id = batchStuRes.data.data.StudentId;

  // Verify Batch-wise Student List endpoint
  const batchStuList = await api(`/college/academic/batches/${batchId}/students`, { token: tokenA });
  assert.equal(batchStuList.status, 200);
  assert.equal(batchStuList.data.data.students.length, 2);

  // Verify Batch-wise Reports (Admissions + Students)
  const batchAdmRpt = await api(`/college/reports/batch_admissions?batchId=${batchId}`, { token: tokenA });
  assert.equal(batchAdmRpt.status, 200);
  assert.equal(batchAdmRpt.data.data.rows.length, 1);
  assert.equal(batchAdmRpt.data.data.rows[0].TotalAdmissions, 1);

  const batchStuRpt = await api(`/college/reports/batch_students?batchId=${batchId}`, { token: tokenA });
  assert.equal(batchStuRpt.status, 200);
  assert.equal(batchStuRpt.data.data.rows.length, 2);

  // Verify Batch-wise Bulk Student Login Generation using batchId filter
  const bulkGen = await api('/college/student-logins/bulk-generate', {
    method: 'POST', token: tokenA,
    body: { mode: 'BATCH', filters: { batchId }, sendEmails: true },
  });
  assert.equal(bulkGen.status, 200);
  assert.equal(bulkGen.data.data.createdCount, 1); // Only student2; student1 skipped & preserved!
  assert.equal(bulkGen.data.data.skippedExistingCount, 1);

  // 12. Staff Allocation (Department + Course + Batch + Class + Semester + Section + Subject) + Attendance + Assignment + Exam Integration
  const allocRes = await api('/college/academic/allocations', {
    method: 'POST', token: tokenA,
    body: { staffId, departmentId: deptId, courseId, batchId, sessionId: ses1.SessionId, classId, semesterId, sectionId, subjectId },
  });
  assert.equal(allocRes.status, 201);

  const attRes = await api('/college/attendance/students', {
    method: 'POST', token: tokenA,
    body: { sessionId: ses1.SessionId, batchId, classId, semesterId, sectionId, subjectId, attendanceDate: '2026-12-17', records: [{ studentId: student1Id, status: 'PRESENT' }] },
  });
  assert.equal(attRes.status, 200);

  const assignRes = await api('/college/assignments', {
    method: 'POST', token: staffToken,
    body: { sessionId: ses1.SessionId, batchId, classId, semesterId, sectionId, subjectId, title: 'C Pointers Assignment', dueDate: '2099-12-31T18:00:00Z', maxMarks: 25 },
  });
  assert.equal(assignRes.status, 201);

  const examRes = await api('/college/examinations', {
    method: 'POST', token: tokenA,
    body: { sessionId: ses1.SessionId, batchId, classId, semesterId, subjectId, examTypeId, gradingId, passingCriteriaId: passCritId, examName: 'Mid Term C', examType: 'INTERNAL', examDate: '2026-12-22', maxMarks: 100, passingMarks: 40 },
  });
  assert.equal(examRes.status, 201);
  const examId = examRes.data.data.ExaminationId;

  // Enter marks (92/100) -> custom GradingSystems scale should assign `O_${suffix}`!
  const markRes = await api(`/college/examinations/${examId}/marks`, {
    method: 'POST', token: tokenA,
    body: { entries: [{ studentId: student1Id, marksObtained: 92, isAbsent: false }] },
  });
  assert.equal(markRes.status, 200);
  const marksList = (await api(`/college/examinations/marks/list?examinationId=${examId}`, { token: tokenA })).data.data;
  assert.equal(marksList[0].Grade, `O_${suffix}`);

  // 13. Safe Deletion Blocks (409) when referenced, and Cross-College Isolation (403 / 404)
  assert.equal((await api(`/college/academic/masters/batches/${batchId}`, { method: 'DELETE', token: tokenA })).status, 409);
  assert.equal((await api(`/college/academic/courses/${courseId}`, { method: 'DELETE', token: tokenA })).status, 409);
  assert.equal((await api(`/college/academic/masters/buildings/${bldId}`, { method: 'DELETE', token: tokenA })).status, 409);
  assert.equal((await api(`/college/academic/masters/designations/${desgId}`, { method: 'DELETE', token: tokenA })).status, 409);

  // Unused laboratory safe-deletes cleanly (200), used classroom blocks (409)
  assert.equal((await api(`/college/academic/masters/classrooms/${roomId}`, { method: 'DELETE', token: tokenA })).status, 409);
  assert.equal((await api(`/college/academic/masters/laboratories/${labId}`, { method: 'DELETE', token: tokenA })).status, 200);

  // College B isolation checks
  assert.equal((await api(`/college/academic/batches/${batchId}/students`, { token: tokenB })).status, 404);
  assert.equal((await api(`/college/academic/masters/batches/${batchId}`, { method: 'DELETE', token: tokenB })).status, 404);
  const crossFkTry = await api('/college/academic/masters/classrooms', {
    method: 'POST', token: tokenB,
    body: { roomCode: `XB_${suffix}`, roomName: 'Cross Room', buildingId: bldId },
  });
  assert.equal(crossFkTry.status, 403);
});
