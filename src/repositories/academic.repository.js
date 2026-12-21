const { sql, executeQuery } = require('../database/queryExecutor');
const { withTransaction } = require('../database/transaction');
const ACADEMIC_SQL = require('../sql/academic.sql');
const { assertIdsInCollege, assertAcademicHierarchy } = require('../utils/tenantGuard.util');
const { ConflictError, NotFoundError, BadRequestError } = require('../utils/appError');

function buildRefMessage(entityLabel, countsObj) {
  const parts = Object.entries(countsObj || {})
    .filter(([, count]) => Number(count) > 0)
    .map(([key, count]) => `${count} ${key.replace(/Count$/, '').toLowerCase()}`);
  if (!parts.length) return null;
  return `Cannot delete ${entityLabel}: it is currently referenced by ${parts.join(', ')}. Deactivate it instead.`;
}

function parseActiveFilter(val) {
  if (val === undefined || val === null || val === '') return null;
  if (val === true || val === 'true' || val === '1' || val === 1) return 1;
  if (val === false || val === 'false' || val === '0' || val === 0) return 0;
  return null;
}

// --- Academic Sessions ---
async function listSessions(collegeId, { search = null, isActive = null } = {}) {
  const res = await executeQuery(ACADEMIC_SQL.LIST_SESSIONS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Search', type: sql.NVarChar(100), value: search || null },
    { name: 'IsActive', type: sql.Bit, value: parseActiveFilter(isActive) },
  ]);
  return res.recordset;
}

async function createSession(collegeId, data) {
  return withTransaction(async (txReq) => {
    if (data.isCurrent) {
      await executeQuery(ACADEMIC_SQL.CLEAR_CURRENT_SESSION, [{ name: 'CollegeId', type: sql.Int, value: collegeId }], txReq);
    }
    const res = await executeQuery(
      ACADEMIC_SQL.CREATE_SESSION,
      [
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'SessionName', type: sql.NVarChar(80), value: data.sessionName },
        { name: 'StartDate', type: sql.Date, value: data.startDate },
        { name: 'EndDate', type: sql.Date, value: data.endDate },
        { name: 'IsCurrent', type: sql.Bit, value: data.isCurrent ? 1 : 0 },
        { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
      ],
      txReq
    );
    return res.recordset[0];
  });
}

async function updateSession(collegeId, sessionId, data) {
  return withTransaction(async (txReq) => {
    if (data.isCurrent) {
      await executeQuery(ACADEMIC_SQL.CLEAR_CURRENT_SESSION, [{ name: 'CollegeId', type: sql.Int, value: collegeId }], txReq);
    }
    const res = await executeQuery(
      ACADEMIC_SQL.UPDATE_SESSION,
      [
        { name: 'SessionId', type: sql.Int, value: sessionId },
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'SessionName', type: sql.NVarChar(80), value: data.sessionName },
        { name: 'StartDate', type: sql.Date, value: data.startDate },
        { name: 'EndDate', type: sql.Date, value: data.endDate },
        { name: 'IsCurrent', type: sql.Bit, value: data.isCurrent ? 1 : 0 },
        { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
      ],
      txReq
    );
    return res.recordset[0] || null;
  });
}

async function setCurrentSession(collegeId, sessionId) {
  return withTransaction(async (txReq) => {
    await executeQuery(ACADEMIC_SQL.CLEAR_CURRENT_SESSION, [{ name: 'CollegeId', type: sql.Int, value: collegeId }], txReq);
    const res = await executeQuery(
      ACADEMIC_SQL.SET_CURRENT_SESSION,
      [
        { name: 'SessionId', type: sql.Int, value: sessionId },
        { name: 'CollegeId', type: sql.Int, value: collegeId },
      ],
      txReq
    );
    return res.recordset[0] || null;
  });
}

async function toggleSessionStatus(collegeId, sessionId, isActive) {
  const res = await executeQuery(ACADEMIC_SQL.TOGGLE_SESSION_STATUS, [
    { name: 'SessionId', type: sql.Int, value: sessionId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'IsActive', type: sql.Bit, value: isActive ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function deleteSessionSafe(collegeId, sessionId) {
  const refRes = await executeQuery(ACADEMIC_SQL.CHECK_SESSION_REFS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Id', type: sql.Int, value: sessionId },
  ]);
  const msg = buildRefMessage('Academic Session', refRes.recordset[0]);
  if (msg) throw new ConflictError(msg);
  return softDeleteEntity(collegeId, 'DELETE_SESSION', 'SessionId', sessionId);
}

// --- Departments ---
async function listDepartments(collegeId, { search = null, isActive = null } = {}) {
  const res = await executeQuery(ACADEMIC_SQL.LIST_DEPARTMENTS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Search', type: sql.NVarChar(100), value: search || null },
    { name: 'IsActive', type: sql.Bit, value: parseActiveFilter(isActive) },
  ]);
  return res.recordset;
}

async function createDepartment(collegeId, data) {
  if (data.hodUserId) await assertIdsInCollege(collegeId, 'Users', [data.hodUserId]);
  const res = await executeQuery(ACADEMIC_SQL.CREATE_DEPARTMENT, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'DepartmentCode', type: sql.NVarChar(30), value: data.departmentCode.toUpperCase() },
    { name: 'DepartmentName', type: sql.NVarChar(150), value: data.departmentName },
    { name: 'Description', type: sql.NVarChar(500), value: data.description || null },
    { name: 'HodUserId', type: sql.Int, value: data.hodUserId || null },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0];
}

async function updateDepartment(collegeId, departmentId, data) {
  if (data.hodUserId) await assertIdsInCollege(collegeId, 'Users', [data.hodUserId]);
  const res = await executeQuery(ACADEMIC_SQL.UPDATE_DEPARTMENT, [
    { name: 'DepartmentId', type: sql.Int, value: departmentId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'DepartmentCode', type: sql.NVarChar(30), value: data.departmentCode.toUpperCase() },
    { name: 'DepartmentName', type: sql.NVarChar(150), value: data.departmentName },
    { name: 'Description', type: sql.NVarChar(500), value: data.description || null },
    { name: 'HodUserId', type: sql.Int, value: data.hodUserId || null },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function toggleDepartmentStatus(collegeId, departmentId, isActive) {
  const res = await executeQuery(ACADEMIC_SQL.TOGGLE_DEPARTMENT_STATUS, [
    { name: 'DepartmentId', type: sql.Int, value: departmentId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'IsActive', type: sql.Bit, value: isActive ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function deleteDepartmentSafe(collegeId, departmentId) {
  const refRes = await executeQuery(ACADEMIC_SQL.CHECK_DEPARTMENT_REFS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Id', type: sql.Int, value: departmentId },
  ]);
  const msg = buildRefMessage('Department', refRes.recordset[0]);
  if (msg) throw new ConflictError(msg);
  return softDeleteEntity(collegeId, 'DELETE_DEPARTMENT', 'DepartmentId', departmentId);
}

// --- Courses ---
async function listCourses(collegeId, { departmentId = null, search = null, isActive = null } = {}) {
  const res = await executeQuery(ACADEMIC_SQL.LIST_COURSES, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'DepartmentId', type: sql.Int, value: departmentId },
    { name: 'Search', type: sql.NVarChar(100), value: search || null },
    { name: 'IsActive', type: sql.Bit, value: parseActiveFilter(isActive) },
  ]);
  return res.recordset;
}

async function createCourse(collegeId, data) {
  if (data.departmentId) await assertIdsInCollege(collegeId, 'Departments', [data.departmentId]);
  const res = await executeQuery(ACADEMIC_SQL.CREATE_COURSE, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
    { name: 'CourseCode', type: sql.NVarChar(30), value: data.courseCode.toUpperCase() },
    { name: 'CourseName', type: sql.NVarChar(150), value: data.courseName },
    { name: 'DurationYears', type: sql.Int, value: data.durationYears || 3 },
    { name: 'TotalSemesters', type: sql.Int, value: data.totalSemesters || 6 },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0];
}

async function updateCourse(collegeId, courseId, data) {
  if (data.departmentId) await assertIdsInCollege(collegeId, 'Departments', [data.departmentId]);
  const res = await executeQuery(ACADEMIC_SQL.UPDATE_COURSE, [
    { name: 'CourseId', type: sql.Int, value: courseId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
    { name: 'CourseCode', type: sql.NVarChar(30), value: data.courseCode.toUpperCase() },
    { name: 'CourseName', type: sql.NVarChar(150), value: data.courseName },
    { name: 'DurationYears', type: sql.Int, value: data.durationYears || 3 },
    { name: 'TotalSemesters', type: sql.Int, value: data.totalSemesters || 6 },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function toggleCourseStatus(collegeId, courseId, isActive) {
  const res = await executeQuery(ACADEMIC_SQL.TOGGLE_COURSE_STATUS, [
    { name: 'CourseId', type: sql.Int, value: courseId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'IsActive', type: sql.Bit, value: isActive ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function deleteCourseSafe(collegeId, courseId) {
  const refRes = await executeQuery(ACADEMIC_SQL.CHECK_COURSE_REFS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Id', type: sql.Int, value: courseId },
  ]);
  const msg = buildRefMessage('Course', refRes.recordset[0]);
  if (msg) throw new ConflictError(msg);
  return softDeleteEntity(collegeId, 'DELETE_COURSE', 'CourseId', courseId);
}

// --- Classes ---
async function listClasses(collegeId, { departmentId = null, courseId = null, sessionId = null, search = null, isActive = null } = {}) {
  const res = await executeQuery(ACADEMIC_SQL.LIST_CLASSES, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'DepartmentId', type: sql.Int, value: departmentId },
    { name: 'CourseId', type: sql.Int, value: courseId },
    { name: 'SessionId', type: sql.Int, value: sessionId },
    { name: 'Search', type: sql.NVarChar(100), value: search || null },
    { name: 'IsActive', type: sql.Bit, value: parseActiveFilter(isActive) },
  ]);
  return res.recordset;
}

async function createClass(collegeId, data) {
  if (data.departmentId) await assertIdsInCollege(collegeId, 'Departments', [data.departmentId]);
  if (data.courseId) await assertIdsInCollege(collegeId, 'Courses', [data.courseId]);
  if (data.specializationId) await assertIdsInCollege(collegeId, 'Specializations', [data.specializationId]);
  if (data.regulationId) await assertIdsInCollege(collegeId, 'AcademicRegulations', [data.regulationId]);
  if (data.shiftId) await assertIdsInCollege(collegeId, 'Shifts', [data.shiftId]);
  await assertIdsInCollege(collegeId, 'AcademicSessions', [data.sessionId]);

  const res = await executeQuery(ACADEMIC_SQL.CREATE_CLASS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
    { name: 'CourseId', type: sql.Int, value: data.courseId || null },
    { name: 'SessionId', type: sql.Int, value: data.sessionId },
    { name: 'SpecializationId', type: sql.Int, value: data.specializationId || null },
    { name: 'RegulationId', type: sql.Int, value: data.regulationId || null },
    { name: 'ShiftId', type: sql.Int, value: data.shiftId || null },
    { name: 'ClassCode', type: sql.NVarChar(30), value: data.classCode ? data.classCode.toUpperCase() : null },
    { name: 'ClassName', type: sql.NVarChar(100), value: data.className },
    { name: 'SemesterOrYear', type: sql.NVarChar(40), value: data.semesterOrYear || data.className },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0];
}

async function updateClass(collegeId, classId, data) {
  if (data.departmentId) await assertIdsInCollege(collegeId, 'Departments', [data.departmentId]);
  if (data.courseId) await assertIdsInCollege(collegeId, 'Courses', [data.courseId]);
  if (data.specializationId) await assertIdsInCollege(collegeId, 'Specializations', [data.specializationId]);
  if (data.regulationId) await assertIdsInCollege(collegeId, 'AcademicRegulations', [data.regulationId]);
  if (data.shiftId) await assertIdsInCollege(collegeId, 'Shifts', [data.shiftId]);
  await assertIdsInCollege(collegeId, 'AcademicSessions', [data.sessionId]);

  const res = await executeQuery(ACADEMIC_SQL.UPDATE_CLASS, [
    { name: 'ClassId', type: sql.Int, value: classId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
    { name: 'CourseId', type: sql.Int, value: data.courseId || null },
    { name: 'SessionId', type: sql.Int, value: data.sessionId },
    { name: 'SpecializationId', type: sql.Int, value: data.specializationId || null },
    { name: 'RegulationId', type: sql.Int, value: data.regulationId || null },
    { name: 'ShiftId', type: sql.Int, value: data.shiftId || null },
    { name: 'ClassCode', type: sql.NVarChar(30), value: data.classCode ? data.classCode.toUpperCase() : null },
    { name: 'ClassName', type: sql.NVarChar(100), value: data.className },
    { name: 'SemesterOrYear', type: sql.NVarChar(40), value: data.semesterOrYear || data.className },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function toggleClassStatus(collegeId, classId, isActive) {
  const res = await executeQuery(ACADEMIC_SQL.TOGGLE_CLASS_STATUS, [
    { name: 'ClassId', type: sql.Int, value: classId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'IsActive', type: sql.Bit, value: isActive ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function deleteClassSafe(collegeId, classId) {
  const refRes = await executeQuery(ACADEMIC_SQL.CHECK_CLASS_REFS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Id', type: sql.Int, value: classId },
  ]);
  const msg = buildRefMessage('Class', refRes.recordset[0]);
  if (msg) throw new ConflictError(msg);
  return softDeleteEntity(collegeId, 'DELETE_CLASS', 'ClassId', classId);
}

// --- Semesters ---
async function listSemesters(collegeId, { classId = null, courseId = null, sessionId = null, batchId = null, search = null, isActive = null } = {}) {
  const res = await executeQuery(ACADEMIC_SQL.LIST_SEMESTERS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ClassId', type: sql.Int, value: classId },
    { name: 'CourseId', type: sql.Int, value: courseId },
    { name: 'SessionId', type: sql.Int, value: sessionId },
    { name: 'BatchId', type: sql.Int, value: batchId },
    { name: 'Search', type: sql.NVarChar(100), value: search || null },
    { name: 'IsActive', type: sql.Bit, value: parseActiveFilter(isActive) },
  ]);
  return res.recordset;
}

async function createSemester(collegeId, data) {
  await assertIdsInCollege(collegeId, 'AcademicSessions', [data.sessionId]);
  if (data.courseId) await assertIdsInCollege(collegeId, 'Courses', [data.courseId]);
  await assertAcademicHierarchy(collegeId, {
    sessionId: data.sessionId,
    courseId: data.courseId || null,
    batchId: data.batchId || null,
    classId: data.classId || null,
  });

  const res = await executeQuery(ACADEMIC_SQL.CREATE_SEMESTER, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SemesterName', type: sql.NVarChar(100), value: data.semesterName },
    { name: 'SemesterNumber', type: sql.Int, value: data.semesterNumber || null },
    { name: 'SemesterCode', type: sql.NVarChar(30), value: data.semesterCode.toUpperCase() },
    { name: 'CourseId', type: sql.Int, value: data.courseId || null },
    { name: 'ClassId', type: sql.Int, value: data.classId || null },
    { name: 'SessionId', type: sql.Int, value: data.sessionId },
    { name: 'BatchId', type: sql.Int, value: data.batchId || null },
    { name: 'StartDate', type: sql.Date, value: data.startDate || null },
    { name: 'EndDate', type: sql.Date, value: data.endDate || null },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0];
}

async function updateSemester(collegeId, semesterId, data) {
  await assertIdsInCollege(collegeId, 'AcademicSessions', [data.sessionId]);
  if (data.courseId) await assertIdsInCollege(collegeId, 'Courses', [data.courseId]);
  await assertAcademicHierarchy(collegeId, {
    sessionId: data.sessionId,
    courseId: data.courseId || null,
    batchId: data.batchId || null,
    classId: data.classId || null,
  });

  const res = await executeQuery(ACADEMIC_SQL.UPDATE_SEMESTER, [
    { name: 'SemesterId', type: sql.Int, value: semesterId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SemesterName', type: sql.NVarChar(100), value: data.semesterName },
    { name: 'SemesterNumber', type: sql.Int, value: data.semesterNumber || null },
    { name: 'SemesterCode', type: sql.NVarChar(30), value: data.semesterCode.toUpperCase() },
    { name: 'CourseId', type: sql.Int, value: data.courseId || null },
    { name: 'ClassId', type: sql.Int, value: data.classId || null },
    { name: 'SessionId', type: sql.Int, value: data.sessionId },
    { name: 'BatchId', type: sql.Int, value: data.batchId || null },
    { name: 'StartDate', type: sql.Date, value: data.startDate || null },
    { name: 'EndDate', type: sql.Date, value: data.endDate || null },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function toggleSemesterStatus(collegeId, semesterId, isActive) {
  const res = await executeQuery(ACADEMIC_SQL.TOGGLE_SEMESTER_STATUS, [
    { name: 'SemesterId', type: sql.Int, value: semesterId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'IsActive', type: sql.Bit, value: isActive ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function deleteSemesterSafe(collegeId, semesterId) {
  const refRes = await executeQuery(ACADEMIC_SQL.CHECK_SEMESTER_REFS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Id', type: sql.Int, value: semesterId },
  ]);
  const msg = buildRefMessage('Semester', refRes.recordset[0]);
  if (msg) throw new ConflictError(msg);
  return softDeleteEntity(collegeId, 'DELETE_SEMESTER', 'SemesterId', semesterId);
}

// --- Sections ---
async function listSections(collegeId, { classId = null, batchId = null, search = null, isActive = null } = {}) {
  const res = await executeQuery(ACADEMIC_SQL.LIST_SECTIONS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ClassId', type: sql.Int, value: classId },
    { name: 'BatchId', type: sql.Int, value: batchId },
    { name: 'Search', type: sql.NVarChar(100), value: search || null },
    { name: 'IsActive', type: sql.Bit, value: parseActiveFilter(isActive) },
  ]);
  return res.recordset;
}

async function createSection(collegeId, data) {
  await assertIdsInCollege(collegeId, 'Classes', [data.classId]);
  if (data.batchId) await assertIdsInCollege(collegeId, 'Batches', [data.batchId]);
  if (data.classTeacherStaffId) await assertIdsInCollege(collegeId, 'Staff', [data.classTeacherStaffId]);
  const res = await executeQuery(ACADEMIC_SQL.CREATE_SECTION, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ClassId', type: sql.Int, value: data.classId },
    { name: 'BatchId', type: sql.Int, value: data.batchId || null },
    { name: 'SectionName', type: sql.NVarChar(30), value: data.sectionName },
    { name: 'Capacity', type: sql.Int, value: data.capacity || 60 },
    { name: 'ClassTeacherStaffId', type: sql.Int, value: data.classTeacherStaffId || null },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0];
}

async function updateSection(collegeId, sectionId, data) {
  await assertIdsInCollege(collegeId, 'Classes', [data.classId]);
  if (data.batchId) await assertIdsInCollege(collegeId, 'Batches', [data.batchId]);
  if (data.classTeacherStaffId) await assertIdsInCollege(collegeId, 'Staff', [data.classTeacherStaffId]);
  const res = await executeQuery(ACADEMIC_SQL.UPDATE_SECTION, [
    { name: 'SectionId', type: sql.Int, value: sectionId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ClassId', type: sql.Int, value: data.classId },
    { name: 'BatchId', type: sql.Int, value: data.batchId || null },
    { name: 'SectionName', type: sql.NVarChar(30), value: data.sectionName },
    { name: 'Capacity', type: sql.Int, value: data.capacity || 60 },
    { name: 'ClassTeacherStaffId', type: sql.Int, value: data.classTeacherStaffId || null },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function toggleSectionStatus(collegeId, sectionId, isActive) {
  const res = await executeQuery(ACADEMIC_SQL.TOGGLE_SECTION_STATUS, [
    { name: 'SectionId', type: sql.Int, value: sectionId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'IsActive', type: sql.Bit, value: isActive ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function deleteSectionSafe(collegeId, sectionId) {
  const refRes = await executeQuery(ACADEMIC_SQL.CHECK_SECTION_REFS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Id', type: sql.Int, value: sectionId },
  ]);
  const msg = buildRefMessage('Section', refRes.recordset[0]);
  if (msg) throw new ConflictError(msg);
  return softDeleteEntity(collegeId, 'DELETE_SECTION', 'SectionId', sectionId);
}

// --- Subjects ---
async function listSubjects(collegeId, { departmentId = null, courseId = null, classId = null, semesterId = null, subjectType = null, search = null, isActive = null } = {}) {
  const res = await executeQuery(ACADEMIC_SQL.LIST_SUBJECTS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'DepartmentId', type: sql.Int, value: departmentId },
    { name: 'CourseId', type: sql.Int, value: courseId },
    { name: 'ClassId', type: sql.Int, value: classId },
    { name: 'SemesterId', type: sql.Int, value: semesterId },
    { name: 'SubjectType', type: sql.NVarChar(20), value: subjectType },
    { name: 'Search', type: sql.NVarChar(100), value: search || null },
    { name: 'IsActive', type: sql.Bit, value: parseActiveFilter(isActive) },
  ]);
  return res.recordset;
}

async function createSubject(collegeId, data) {
  if (data.departmentId) await assertIdsInCollege(collegeId, 'Departments', [data.departmentId]);
  if (data.courseId) await assertIdsInCollege(collegeId, 'Courses', [data.courseId]);
  if (data.classId) await assertIdsInCollege(collegeId, 'Classes', [data.classId]);
  if (data.semesterId) await assertIdsInCollege(collegeId, 'Semesters', [data.semesterId]);
  if (data.specializationId) await assertIdsInCollege(collegeId, 'Specializations', [data.specializationId]);
  if (data.regulationId) await assertIdsInCollege(collegeId, 'AcademicRegulations', [data.regulationId]);

  const maxMarks = Number(data.maxMarks ?? 100);
  const res = await executeQuery(ACADEMIC_SQL.CREATE_SUBJECT, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'CourseId', type: sql.Int, value: data.courseId || null },
    { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
    { name: 'ClassId', type: sql.Int, value: data.classId || null },
    { name: 'SemesterId', type: sql.Int, value: data.semesterId || null },
    { name: 'SpecializationId', type: sql.Int, value: data.specializationId || null },
    { name: 'RegulationId', type: sql.Int, value: data.regulationId || null },
    { name: 'SubjectCode', type: sql.NVarChar(30), value: data.subjectCode.toUpperCase() },
    { name: 'SubjectName', type: sql.NVarChar(150), value: data.subjectName },
    { name: 'SubjectType', type: sql.NVarChar(20), value: data.subjectType || 'THEORY' },
    { name: 'MaxInternalMarks', type: sql.Decimal(6, 2), value: data.maxInternalMarks ?? 30 },
    { name: 'MaxExternalMarks', type: sql.Decimal(6, 2), value: data.maxExternalMarks ?? 70 },
    { name: 'MaxPracticalMarks', type: sql.Decimal(6, 2), value: data.maxPracticalMarks ?? 0 },
    { name: 'MaxMarks', type: sql.Decimal(6, 2), value: maxMarks },
    { name: 'PassingMarks', type: sql.Decimal(6, 2), value: data.passingMarks ?? 40 },
    { name: 'Credits', type: sql.Decimal(4, 1), value: data.credits ?? 4 },
    { name: 'SyllabusSummary', type: sql.NVarChar(sql.MAX), value: data.syllabusSummary || null },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0];
}

async function updateSubject(collegeId, subjectId, data) {
  if (data.departmentId) await assertIdsInCollege(collegeId, 'Departments', [data.departmentId]);
  if (data.courseId) await assertIdsInCollege(collegeId, 'Courses', [data.courseId]);
  if (data.classId) await assertIdsInCollege(collegeId, 'Classes', [data.classId]);
  if (data.semesterId) await assertIdsInCollege(collegeId, 'Semesters', [data.semesterId]);
  if (data.specializationId) await assertIdsInCollege(collegeId, 'Specializations', [data.specializationId]);
  if (data.regulationId) await assertIdsInCollege(collegeId, 'AcademicRegulations', [data.regulationId]);

  const maxMarks = Number(data.maxMarks ?? 100);
  const res = await executeQuery(ACADEMIC_SQL.UPDATE_SUBJECT, [
    { name: 'SubjectId', type: sql.Int, value: subjectId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'CourseId', type: sql.Int, value: data.courseId || null },
    { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
    { name: 'ClassId', type: sql.Int, value: data.classId || null },
    { name: 'SemesterId', type: sql.Int, value: data.semesterId || null },
    { name: 'SpecializationId', type: sql.Int, value: data.specializationId || null },
    { name: 'RegulationId', type: sql.Int, value: data.regulationId || null },
    { name: 'SubjectCode', type: sql.NVarChar(30), value: data.subjectCode.toUpperCase() },
    { name: 'SubjectName', type: sql.NVarChar(150), value: data.subjectName },
    { name: 'SubjectType', type: sql.NVarChar(20), value: data.subjectType || 'THEORY' },
    { name: 'MaxInternalMarks', type: sql.Decimal(6, 2), value: data.maxInternalMarks ?? 30 },
    { name: 'MaxExternalMarks', type: sql.Decimal(6, 2), value: data.maxExternalMarks ?? 70 },
    { name: 'MaxPracticalMarks', type: sql.Decimal(6, 2), value: data.maxPracticalMarks ?? 0 },
    { name: 'MaxMarks', type: sql.Decimal(6, 2), value: maxMarks },
    { name: 'PassingMarks', type: sql.Decimal(6, 2), value: data.passingMarks ?? 40 },
    { name: 'Credits', type: sql.Decimal(4, 1), value: data.credits ?? 4 },
    { name: 'SyllabusSummary', type: sql.NVarChar(sql.MAX), value: data.syllabusSummary || null },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function toggleSubjectStatus(collegeId, subjectId, isActive) {
  const res = await executeQuery(ACADEMIC_SQL.TOGGLE_SUBJECT_STATUS, [
    { name: 'SubjectId', type: sql.Int, value: subjectId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'IsActive', type: sql.Bit, value: isActive ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function deleteSubjectSafe(collegeId, subjectId) {
  const refRes = await executeQuery(ACADEMIC_SQL.CHECK_SUBJECT_REFS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Id', type: sql.Int, value: subjectId },
  ]);
  const msg = buildRefMessage('Subject', refRes.recordset[0]);
  if (msg) throw new ConflictError(msg);
  return softDeleteEntity(collegeId, 'DELETE_SUBJECT', 'SubjectId', subjectId);
}

// --- Allocations, Timetables, Calendar, Holidays ---
async function listAllocations(collegeId, { staffId = null, classId = null, batchId = null, departmentId = null, courseId = null } = {}) {
  const res = await executeQuery(ACADEMIC_SQL.LIST_ALLOCATIONS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'StaffId', type: sql.Int, value: staffId },
    { name: 'ClassId', type: sql.Int, value: classId },
    { name: 'BatchId', type: sql.Int, value: batchId },
    { name: 'DepartmentId', type: sql.Int, value: departmentId },
    { name: 'CourseId', type: sql.Int, value: courseId },
  ]);
  return res.recordset;
}

async function createAllocation(collegeId, data) {
  await assertIdsInCollege(collegeId, 'Staff', [data.staffId]);
  await assertIdsInCollege(collegeId, 'AcademicSessions', [data.sessionId]);
  await assertIdsInCollege(collegeId, 'Classes', [data.classId]);
  await assertIdsInCollege(collegeId, 'Subjects', [data.subjectId]);
  if (data.departmentId) await assertIdsInCollege(collegeId, 'Departments', [data.departmentId]);
  if (data.courseId) await assertIdsInCollege(collegeId, 'Courses', [data.courseId]);
  await assertAcademicHierarchy(collegeId, {
    sessionId: data.sessionId,
    courseId: data.courseId || null,
    batchId: data.batchId || null,
    classId: data.classId,
    semesterId: data.semesterId || null,
    sectionId: data.sectionId || null,
  });

  const dupRes = await executeQuery(ACADEMIC_SQL.FIND_DUPLICATE_ALLOCATION, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'StaffId', type: sql.Int, value: data.staffId },
    { name: 'SessionId', type: sql.Int, value: data.sessionId },
    { name: 'ClassId', type: sql.Int, value: data.classId },
    { name: 'SectionId', type: sql.Int, value: data.sectionId || null },
    { name: 'SubjectId', type: sql.Int, value: data.subjectId },
  ]);
  if (dupRes.recordset.length) {
    throw new ConflictError('This staff member is already assigned to the selected subject, class, section, and session');
  }

  const res = await executeQuery(ACADEMIC_SQL.CREATE_ALLOCATION, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'StaffId', type: sql.Int, value: data.staffId },
    { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
    { name: 'CourseId', type: sql.Int, value: data.courseId || null },
    { name: 'BatchId', type: sql.Int, value: data.batchId || null },
    { name: 'SessionId', type: sql.Int, value: data.sessionId },
    { name: 'ClassId', type: sql.Int, value: data.classId },
    { name: 'SectionId', type: sql.Int, value: data.sectionId || null },
    { name: 'SubjectId', type: sql.Int, value: data.subjectId },
    { name: 'SemesterId', type: sql.Int, value: data.semesterId || null },
  ]);
  return res.recordset[0];
}

async function listTimetables(collegeId, { classId = null, sectionId = null, staffId = null, batchId = null } = {}) {
  const res = await executeQuery(ACADEMIC_SQL.LIST_TIMETABLES, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ClassId', type: sql.Int, value: classId },
    { name: 'SectionId', type: sql.Int, value: sectionId },
    { name: 'StaffId', type: sql.Int, value: staffId },
    { name: 'BatchId', type: sql.Int, value: batchId },
  ]);
  return res.recordset;
}

function validateTimeRange(startTime, endTime) {
  const s = String(startTime || '').trim();
  const e = String(endTime || '').trim();
  if (!/^\d{2}:\d{2}$/.test(s) || !/^\d{2}:\d{2}$/.test(e)) {
    throw new BadRequestError('Start time and end time must use HH:MM (24-hour) format');
  }
  if (s >= e) {
    throw new BadRequestError('End time must be after start time');
  }
  return { startTime: s, endTime: e };
}

async function assertNoTimetableConflict(collegeId, data, excludeTimetableId = null) {
  const { startTime, endTime } = validateTimeRange(data.startTime, data.endTime);
  const res = await executeQuery(ACADEMIC_SQL.CHECK_TIMETABLE_CONFLICTS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SessionId', type: sql.Int, value: data.sessionId },
    { name: 'DayOfWeek', type: sql.NVarChar(15), value: String(data.dayOfWeek || '').toUpperCase() },
    { name: 'StartTime', type: sql.NVarChar(10), value: startTime },
    { name: 'EndTime', type: sql.NVarChar(10), value: endTime },
    { name: 'ClassId', type: sql.Int, value: data.classId },
    { name: 'SectionId', type: sql.Int, value: data.sectionId || null },
    { name: 'StaffId', type: sql.Int, value: data.staffId || null },
    { name: 'ClassroomId', type: sql.Int, value: data.classroomId || null },
    { name: 'LabId', type: sql.Int, value: data.labId || null },
    { name: 'RoomNo', type: sql.NVarChar(40), value: data.roomNo || null },
    { name: 'ExcludeTimetableId', type: sql.Int, value: excludeTimetableId },
  ]);
  if (res.recordset.length) {
    const c = res.recordset[0];
    const reason = c.ConflictType === 'STAFF_CONFLICT'
      ? `Staff member "${c.StaffName || c.StaffId}" is already scheduled`
      : c.ConflictType === 'ROOM_CONFLICT'
        ? `Room/Lab "${c.RoomNo || c.ClassroomId || c.LabId}" is already booked`
        : `Class "${c.ClassName}${c.SectionName ? ` - ${c.SectionName}` : ''}" already has a lecture`;
    throw new ConflictError(`Timetable conflict on ${c.DayOfWeek} (${c.StartTime}-${c.EndTime}): ${reason}`);
  }
  return { startTime, endTime };
}

async function createTimetable(collegeId, data) {
  await assertIdsInCollege(collegeId, 'AcademicSessions', [data.sessionId]);
  await assertIdsInCollege(collegeId, 'Classes', [data.classId]);
  await assertIdsInCollege(collegeId, 'Subjects', [data.subjectId]);
  if (data.staffId) await assertIdsInCollege(collegeId, 'Staff', [data.staffId]);
  if (data.workingDayId) await assertIdsInCollege(collegeId, 'WorkingDays', [data.workingDayId]);
  if (data.timeSlotId) await assertIdsInCollege(collegeId, 'TimeSlots', [data.timeSlotId]);
  if (data.classroomId) await assertIdsInCollege(collegeId, 'Classrooms', [data.classroomId]);
  if (data.labId) await assertIdsInCollege(collegeId, 'Laboratories', [data.labId]);
  await assertAcademicHierarchy(collegeId, {
    sessionId: data.sessionId,
    batchId: data.batchId || null,
    classId: data.classId,
    semesterId: data.semesterId || null,
    sectionId: data.sectionId || null,
  });

  const { startTime, endTime } = await assertNoTimetableConflict(collegeId, data, null);

  const res = await executeQuery(ACADEMIC_SQL.CREATE_TIMETABLE, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SessionId', type: sql.Int, value: data.sessionId },
    { name: 'BatchId', type: sql.Int, value: data.batchId || null },
    { name: 'ClassId', type: sql.Int, value: data.classId },
    { name: 'SectionId', type: sql.Int, value: data.sectionId || null },
    { name: 'SubjectId', type: sql.Int, value: data.subjectId },
    { name: 'StaffId', type: sql.Int, value: data.staffId || null },
    { name: 'SemesterId', type: sql.Int, value: data.semesterId || null },
    { name: 'WorkingDayId', type: sql.Int, value: data.workingDayId || null },
    { name: 'TimeSlotId', type: sql.Int, value: data.timeSlotId || null },
    { name: 'ClassroomId', type: sql.Int, value: data.classroomId || null },
    { name: 'LabId', type: sql.Int, value: data.labId || null },
    { name: 'DayOfWeek', type: sql.NVarChar(15), value: data.dayOfWeek.toUpperCase() },
    { name: 'StartTime', type: sql.NVarChar(10), value: startTime },
    { name: 'EndTime', type: sql.NVarChar(10), value: endTime },
    { name: 'RoomNo', type: sql.NVarChar(40), value: data.roomNo || null },
  ]);
  return res.recordset[0];
}

async function updateTimetable(collegeId, timetableId, data) {
  await assertIdsInCollege(collegeId, 'AcademicSessions', [data.sessionId]);
  await assertIdsInCollege(collegeId, 'Classes', [data.classId]);
  await assertIdsInCollege(collegeId, 'Subjects', [data.subjectId]);
  if (data.staffId) await assertIdsInCollege(collegeId, 'Staff', [data.staffId]);
  if (data.workingDayId) await assertIdsInCollege(collegeId, 'WorkingDays', [data.workingDayId]);
  if (data.timeSlotId) await assertIdsInCollege(collegeId, 'TimeSlots', [data.timeSlotId]);
  if (data.classroomId) await assertIdsInCollege(collegeId, 'Classrooms', [data.classroomId]);
  if (data.labId) await assertIdsInCollege(collegeId, 'Laboratories', [data.labId]);
  await assertAcademicHierarchy(collegeId, {
    sessionId: data.sessionId,
    batchId: data.batchId || null,
    classId: data.classId,
    semesterId: data.semesterId || null,
    sectionId: data.sectionId || null,
  });

  const { startTime, endTime } = await assertNoTimetableConflict(collegeId, data, timetableId);

  const res = await executeQuery(ACADEMIC_SQL.UPDATE_TIMETABLE, [
    { name: 'TimetableId', type: sql.Int, value: timetableId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SessionId', type: sql.Int, value: data.sessionId },
    { name: 'BatchId', type: sql.Int, value: data.batchId || null },
    { name: 'ClassId', type: sql.Int, value: data.classId },
    { name: 'SectionId', type: sql.Int, value: data.sectionId || null },
    { name: 'SubjectId', type: sql.Int, value: data.subjectId },
    { name: 'StaffId', type: sql.Int, value: data.staffId || null },
    { name: 'SemesterId', type: sql.Int, value: data.semesterId || null },
    { name: 'WorkingDayId', type: sql.Int, value: data.workingDayId || null },
    { name: 'TimeSlotId', type: sql.Int, value: data.timeSlotId || null },
    { name: 'ClassroomId', type: sql.Int, value: data.classroomId || null },
    { name: 'LabId', type: sql.Int, value: data.labId || null },
    { name: 'DayOfWeek', type: sql.NVarChar(15), value: data.dayOfWeek.toUpperCase() },
    { name: 'StartTime', type: sql.NVarChar(10), value: startTime },
    { name: 'EndTime', type: sql.NVarChar(10), value: endTime },
    { name: 'RoomNo', type: sql.NVarChar(40), value: data.roomNo || null },
  ]);
  return res.recordset[0] || null;
}

async function listCalendar(collegeId) {
  const res = await executeQuery(ACADEMIC_SQL.LIST_CALENDAR, [{ name: 'CollegeId', type: sql.Int, value: collegeId }]);
  return res.recordset;
}

async function createCalendarEvent(collegeId, data) {
  if (data.startDate && data.endDate && data.startDate > data.endDate) {
    throw new BadRequestError('Event end date cannot be before start date');
  }
  const res = await executeQuery(ACADEMIC_SQL.CREATE_CALENDAR, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SessionId', type: sql.Int, value: data.sessionId || null },
    { name: 'Title', type: sql.NVarChar(200), value: data.title },
    { name: 'EventType', type: sql.NVarChar(30), value: data.eventType || 'ACADEMIC' },
    { name: 'StartDate', type: sql.Date, value: data.startDate },
    { name: 'EndDate', type: sql.Date, value: data.endDate },
    { name: 'Description', type: sql.NVarChar(500), value: data.description || null },
  ]);
  return res.recordset[0];
}

async function updateCalendarEvent(collegeId, calendarId, data) {
  if (data.startDate && data.endDate && data.startDate > data.endDate) {
    throw new BadRequestError('Event end date cannot be before start date');
  }
  const res = await executeQuery(ACADEMIC_SQL.UPDATE_CALENDAR, [
    { name: 'CalendarId', type: sql.Int, value: calendarId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SessionId', type: sql.Int, value: data.sessionId || null },
    { name: 'Title', type: sql.NVarChar(200), value: data.title },
    { name: 'EventType', type: sql.NVarChar(30), value: data.eventType || 'ACADEMIC' },
    { name: 'StartDate', type: sql.Date, value: data.startDate },
    { name: 'EndDate', type: sql.Date, value: data.endDate },
    { name: 'Description', type: sql.NVarChar(500), value: data.description || null },
  ]);
  return res.recordset[0] || null;
}

async function listHolidays(collegeId) {
  const res = await executeQuery(ACADEMIC_SQL.LIST_HOLIDAYS, [{ name: 'CollegeId', type: sql.Int, value: collegeId }]);
  return res.recordset;
}

async function createHoliday(collegeId, data) {
  const res = await executeQuery(ACADEMIC_SQL.CREATE_HOLIDAY, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SessionId', type: sql.Int, value: data.sessionId || null },
    { name: 'HolidayName', type: sql.NVarChar(150), value: data.holidayName },
    { name: 'HolidayDate', type: sql.Date, value: data.holidayDate },
    { name: 'Description', type: sql.NVarChar(300), value: data.description || null },
  ]);
  return res.recordset[0];
}

async function updateHoliday(collegeId, holidayId, data) {
  const res = await executeQuery(ACADEMIC_SQL.UPDATE_HOLIDAY, [
    { name: 'HolidayId', type: sql.Int, value: holidayId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'SessionId', type: sql.Int, value: data.sessionId || null },
    { name: 'HolidayName', type: sql.NVarChar(150), value: data.holidayName },
    { name: 'HolidayDate', type: sql.Date, value: data.holidayDate },
    { name: 'Description', type: sql.NVarChar(300), value: data.description || null },
  ]);
  return res.recordset[0] || null;
}

async function listHodCandidates(collegeId) {
  const res = await executeQuery(ACADEMIC_SQL.LIST_HOD_CANDIDATES, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.recordset;
}

async function softDeleteEntity(collegeId, sqlKey, paramName, id) {
  const res = await executeQuery(ACADEMIC_SQL[sqlKey], [
    { name: paramName, type: sql.Int, value: id },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.rowsAffected[0] > 0;
}

module.exports = {
  listSessions,
  createSession,
  updateSession,
  setCurrentSession,
  toggleSessionStatus,
  deleteSessionSafe,
  listDepartments,
  createDepartment,
  updateDepartment,
  toggleDepartmentStatus,
  deleteDepartmentSafe,
  listCourses,
  createCourse,
  updateCourse,
  toggleCourseStatus,
  deleteCourseSafe,
  listClasses,
  createClass,
  updateClass,
  toggleClassStatus,
  deleteClassSafe,
  listSemesters,
  createSemester,
  updateSemester,
  toggleSemesterStatus,
  deleteSemesterSafe,
  listSections,
  createSection,
  updateSection,
  toggleSectionStatus,
  deleteSectionSafe,
  listSubjects,
  createSubject,
  updateSubject,
  toggleSubjectStatus,
  deleteSubjectSafe,
  listAllocations,
  createAllocation,
  listTimetables,
  createTimetable,
  updateTimetable,
  listCalendar,
  createCalendarEvent,
  updateCalendarEvent,
  listHolidays,
  createHoliday,
  updateHoliday,
  listHodCandidates,
  softDeleteEntity,
};
