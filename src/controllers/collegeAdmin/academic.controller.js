const asyncHandler = require('../../utils/asyncHandler');
const { sql, executeQuery } = require('../../database/queryExecutor');
const academicRepo = require('../../repositories/academic.repository');
const auditRepo = require('../../repositories/audit.repository');
const { sendSuccess, sendCreated } = require('../../utils/apiResponse');
const { NotFoundError, ForbiddenError } = require('../../utils/appError');
const { MODULE_CODES } = require('../../config/constants');

function assertHodDeptAccess(req, targetDeptId = null) {
  if (req.user?.userType !== 'HOD') return null;
  const hodDeptId = req.user.departmentId || null;
  if (!hodDeptId) {
    throw new ForbiddenError('No department is assigned to this HOD account');
  }
  if (targetDeptId !== null && targetDeptId !== undefined && Number(targetDeptId) !== Number(hodDeptId)) {
    throw new ForbiddenError('HOD can only manage records in their authorized department');
  }
  return hodDeptId;
}

async function assertHodOwnsRecord(req, tableName, idColumn, id) {
  if (req.user?.userType !== 'HOD') return;
  const hodDeptId = assertHodDeptAccess(req);
  const res = await executeQuery(
    `SELECT TOP 1 DepartmentId FROM dbo.${tableName} WHERE CollegeId = @CollegeId AND ${idColumn} = @Id AND IsDeleted = 0`,
    [
      { name: 'CollegeId', type: sql.Int, value: req.tenant.collegeId },
      { name: 'Id', type: sql.Int, value: id },
    ]
  );
  if (!res.recordset.length) throw new NotFoundError('Record not found');
  if (Number(res.recordset[0].DepartmentId) !== Number(hodDeptId)) {
    throw new ForbiddenError('HOD can only modify records belonging to their assigned department');
  }
}

async function auditAcademic(req, actionType, entityType, entityId, newValues = null) {
  await auditRepo.logActivity({
    collegeId: req.tenant.collegeId,
    userId: req.user.userId,
    moduleCode: MODULE_CODES.ACADEMIC,
    actionType,
    entityType,
    entityId,
    newValues,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  }).catch(() => { });
}

// --- Sessions ---
const listSessions = asyncHandler(async (req, res) => sendSuccess(res, {
  data: await academicRepo.listSessions(req.tenant.collegeId, { search: req.query.search, isActive: req.query.isActive }),
}));
const createSession = asyncHandler(async (req, res) => {
  const created = await academicRepo.createSession(req.tenant.collegeId, req.body);
  await auditAcademic(req, 'CREATE_SESSION', 'AcademicSessions', created.SessionId, req.body);
  return sendCreated(res, created, 'Academic session created');
});
const updateSession = asyncHandler(async (req, res) => {
  const updated = await academicRepo.updateSession(req.tenant.collegeId, parseInt(req.params.id, 10), req.body);
  if (!updated) throw new NotFoundError('Academic session not found');
  await auditAcademic(req, 'UPDATE_SESSION', 'AcademicSessions', updated.SessionId, req.body);
  return sendSuccess(res, { data: updated, message: 'Academic session updated' });
});
const setCurrentSession = asyncHandler(async (req, res) => {
  const updated = await academicRepo.setCurrentSession(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!updated) throw new NotFoundError('Academic session not found');
  await auditAcademic(req, 'SET_CURRENT_SESSION', 'AcademicSessions', updated.SessionId);
  return sendSuccess(res, { data: updated, message: `${updated.SessionName} set as current session` });
});
const toggleSessionStatus = asyncHandler(async (req, res) => {
  const updated = await academicRepo.toggleSessionStatus(req.tenant.collegeId, parseInt(req.params.id, 10), req.body.isActive);
  if (!updated) throw new NotFoundError('Academic session not found');
  await auditAcademic(req, 'TOGGLE_SESSION_STATUS', 'AcademicSessions', updated.SessionId, { isActive: req.body.isActive });
  return sendSuccess(res, { data: updated, message: `Session ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteSession = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const ok = await academicRepo.deleteSessionSafe(req.tenant.collegeId, id);
  if (!ok) throw new NotFoundError('Academic session not found');
  await auditAcademic(req, 'DELETE_SESSION', 'AcademicSessions', id);
  return sendSuccess(res, { message: 'Academic session deleted' });
});

// --- Departments ---
const listDepartments = asyncHandler(async (req, res) => {
  const hodDeptId = assertHodDeptAccess(req);
  const rows = await academicRepo.listDepartments(req.tenant.collegeId, { search: req.query.search, isActive: req.query.isActive });
  return sendSuccess(res, { data: hodDeptId ? rows.filter((d) => d.DepartmentId === hodDeptId) : rows });
});
const createDepartment = asyncHandler(async (req, res) => {
  if (req.user?.userType === 'HOD') throw new ForbiddenError('Only College Admin can create new departments');
  const created = await academicRepo.createDepartment(req.tenant.collegeId, req.body);
  await auditAcademic(req, 'CREATE_DEPARTMENT', 'Departments', created.DepartmentId, req.body);
  return sendCreated(res, created, 'Department created');
});
const updateDepartment = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  assertHodDeptAccess(req, id);
  const updated = await academicRepo.updateDepartment(req.tenant.collegeId, id, req.body);
  if (!updated) throw new NotFoundError('Department not found');
  await auditAcademic(req, 'UPDATE_DEPARTMENT', 'Departments', updated.DepartmentId, req.body);
  return sendSuccess(res, { data: updated, message: 'Department updated' });
});
const toggleDepartmentStatus = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  assertHodDeptAccess(req, id);
  const updated = await academicRepo.toggleDepartmentStatus(req.tenant.collegeId, id, req.body.isActive);
  if (!updated) throw new NotFoundError('Department not found');
  await auditAcademic(req, 'TOGGLE_DEPARTMENT_STATUS', 'Departments', id, { isActive: req.body.isActive });
  return sendSuccess(res, { data: updated, message: `Department ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteDepartment = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  assertHodDeptAccess(req, id);
  const ok = await academicRepo.deleteDepartmentSafe(req.tenant.collegeId, id);
  if (!ok) throw new NotFoundError('Department not found');
  await auditAcademic(req, 'DELETE_DEPARTMENT', 'Departments', id);
  return sendSuccess(res, { message: 'Department deleted' });
});

// --- Courses ---
const listCourses = asyncHandler(async (req, res) => {
  const requestedDeptId = req.query.departmentId ? parseInt(req.query.departmentId, 10) : null;
  const hodDeptId = assertHodDeptAccess(req, requestedDeptId);
  return sendSuccess(res, {
    data: await academicRepo.listCourses(req.tenant.collegeId, {
      departmentId: hodDeptId || requestedDeptId,
      search: req.query.search,
      isActive: req.query.isActive,
    }),
  });
});
const createCourse = asyncHandler(async (req, res) => {
  const hodDeptId = assertHodDeptAccess(req, req.body.departmentId ?? null);
  const payload = hodDeptId ? { ...req.body, departmentId: hodDeptId } : req.body;
  const created = await academicRepo.createCourse(req.tenant.collegeId, payload);
  await auditAcademic(req, 'CREATE_COURSE', 'Courses', created.CourseId, payload);
  return sendCreated(res, created, 'Course created');
});
const updateCourse = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await assertHodOwnsRecord(req, 'Courses', 'CourseId', id);
  assertHodDeptAccess(req, req.body.departmentId ?? null);
  const updated = await academicRepo.updateCourse(req.tenant.collegeId, id, req.body);
  if (!updated) throw new NotFoundError('Course not found');
  await auditAcademic(req, 'UPDATE_COURSE', 'Courses', updated.CourseId, req.body);
  return sendSuccess(res, { data: updated, message: 'Course updated' });
});
const toggleCourseStatus = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await assertHodOwnsRecord(req, 'Courses', 'CourseId', id);
  const updated = await academicRepo.toggleCourseStatus(req.tenant.collegeId, id, req.body.isActive);
  if (!updated) throw new NotFoundError('Course not found');
  await auditAcademic(req, 'TOGGLE_COURSE_STATUS', 'Courses', id, { isActive: req.body.isActive });
  return sendSuccess(res, { data: updated, message: `Course ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteCourse = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await assertHodOwnsRecord(req, 'Courses', 'CourseId', id);
  const ok = await academicRepo.deleteCourseSafe(req.tenant.collegeId, id);
  if (!ok) throw new NotFoundError('Course not found');
  await auditAcademic(req, 'DELETE_COURSE', 'Courses', id);
  return sendSuccess(res, { message: 'Course deleted' });
});

// --- Classes ---
const listClasses = asyncHandler(async (req, res) => {
  const requestedDeptId = req.query.departmentId ? parseInt(req.query.departmentId, 10) : null;
  const hodDeptId = assertHodDeptAccess(req, requestedDeptId);
  return sendSuccess(res, {
    data: await academicRepo.listClasses(req.tenant.collegeId, {
      departmentId: hodDeptId || requestedDeptId,
      courseId: req.query.courseId ? parseInt(req.query.courseId, 10) : null,
      sessionId: req.query.sessionId ? parseInt(req.query.sessionId, 10) : null,
      search: req.query.search,
      isActive: req.query.isActive,
    }),
  });
});
const createClass = asyncHandler(async (req, res) => {
  const hodDeptId = assertHodDeptAccess(req, req.body.departmentId ?? null);
  const payload = hodDeptId ? { ...req.body, departmentId: hodDeptId } : req.body;
  const created = await academicRepo.createClass(req.tenant.collegeId, payload);
  await auditAcademic(req, 'CREATE_CLASS', 'Classes', created.ClassId, payload);
  return sendCreated(res, created, 'Class created');
});
const updateClass = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await assertHodOwnsRecord(req, 'Classes', 'ClassId', id);
  assertHodDeptAccess(req, req.body.departmentId ?? null);
  const updated = await academicRepo.updateClass(req.tenant.collegeId, id, req.body);
  if (!updated) throw new NotFoundError('Class not found');
  await auditAcademic(req, 'UPDATE_CLASS', 'Classes', updated.ClassId, req.body);
  return sendSuccess(res, { data: updated, message: 'Class updated' });
});
const toggleClassStatus = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await assertHodOwnsRecord(req, 'Classes', 'ClassId', id);
  const updated = await academicRepo.toggleClassStatus(req.tenant.collegeId, id, req.body.isActive);
  if (!updated) throw new NotFoundError('Class not found');
  await auditAcademic(req, 'TOGGLE_CLASS_STATUS', 'Classes', id, { isActive: req.body.isActive });
  return sendSuccess(res, { data: updated, message: `Class ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteClass = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await assertHodOwnsRecord(req, 'Classes', 'ClassId', id);
  const ok = await academicRepo.deleteClassSafe(req.tenant.collegeId, id);
  if (!ok) throw new NotFoundError('Class not found');
  await auditAcademic(req, 'DELETE_CLASS', 'Classes', id);
  return sendSuccess(res, { message: 'Class deleted' });
});

// --- Semesters ---
const listSemesters = asyncHandler(async (req, res) => sendSuccess(res, {
  data: await academicRepo.listSemesters(req.tenant.collegeId, {
    classId: req.query.classId ? parseInt(req.query.classId, 10) : null,
    courseId: req.query.courseId ? parseInt(req.query.courseId, 10) : null,
    sessionId: req.query.sessionId ? parseInt(req.query.sessionId, 10) : null,
    batchId: req.query.batchId ? parseInt(req.query.batchId, 10) : null,
    search: req.query.search,
    isActive: req.query.isActive,
  }),
}));
const createSemester = asyncHandler(async (req, res) => {
  const created = await academicRepo.createSemester(req.tenant.collegeId, req.body);
  await auditAcademic(req, 'CREATE_SEMESTER', 'Semesters', created.SemesterId, req.body);
  return sendCreated(res, created, 'Semester created');
});
const updateSemester = asyncHandler(async (req, res) => {
  const updated = await academicRepo.updateSemester(req.tenant.collegeId, parseInt(req.params.id, 10), req.body);
  if (!updated) throw new NotFoundError('Semester not found');
  await auditAcademic(req, 'UPDATE_SEMESTER', 'Semesters', updated.SemesterId, req.body);
  return sendSuccess(res, { data: updated, message: 'Semester updated' });
});
const toggleSemesterStatus = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const updated = await academicRepo.toggleSemesterStatus(req.tenant.collegeId, id, req.body.isActive);
  if (!updated) throw new NotFoundError('Semester not found');
  await auditAcademic(req, 'TOGGLE_SEMESTER_STATUS', 'Semesters', id, { isActive: req.body.isActive });
  return sendSuccess(res, { data: updated, message: `Semester ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteSemester = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const ok = await academicRepo.deleteSemesterSafe(req.tenant.collegeId, id);
  if (!ok) throw new NotFoundError('Semester not found');
  await auditAcademic(req, 'DELETE_SEMESTER', 'Semesters', id);
  return sendSuccess(res, { message: 'Semester deleted' });
});

// --- Sections ---
const listSections = asyncHandler(async (req, res) => sendSuccess(res, {
  data: await academicRepo.listSections(req.tenant.collegeId, {
    classId: req.query.classId ? parseInt(req.query.classId, 10) : null,
    batchId: req.query.batchId ? parseInt(req.query.batchId, 10) : null,
    search: req.query.search,
    isActive: req.query.isActive,
  }),
}));
const createSection = asyncHandler(async (req, res) => {
  const created = await academicRepo.createSection(req.tenant.collegeId, req.body);
  await auditAcademic(req, 'CREATE_SECTION', 'Sections', created.SectionId, req.body);
  return sendCreated(res, created, 'Section created');
});
const updateSection = asyncHandler(async (req, res) => {
  const updated = await academicRepo.updateSection(req.tenant.collegeId, parseInt(req.params.id, 10), req.body);
  if (!updated) throw new NotFoundError('Section not found');
  await auditAcademic(req, 'UPDATE_SECTION', 'Sections', updated.SectionId, req.body);
  return sendSuccess(res, { data: updated, message: 'Section updated' });
});
const toggleSectionStatus = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const updated = await academicRepo.toggleSectionStatus(req.tenant.collegeId, id, req.body.isActive);
  if (!updated) throw new NotFoundError('Section not found');
  await auditAcademic(req, 'TOGGLE_SECTION_STATUS', 'Sections', id, { isActive: req.body.isActive });
  return sendSuccess(res, { data: updated, message: `Section ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteSection = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const ok = await academicRepo.deleteSectionSafe(req.tenant.collegeId, id);
  if (!ok) throw new NotFoundError('Section not found');
  await auditAcademic(req, 'DELETE_SECTION', 'Sections', id);
  return sendSuccess(res, { message: 'Section deleted' });
});

// --- Subjects ---
const listSubjects = asyncHandler(async (req, res) => {
  const requestedDeptId = req.query.departmentId ? parseInt(req.query.departmentId, 10) : null;
  const hodDeptId = assertHodDeptAccess(req, requestedDeptId);
  return sendSuccess(res, {
    data: await academicRepo.listSubjects(req.tenant.collegeId, {
      departmentId: hodDeptId || requestedDeptId,
      courseId: req.query.courseId ? parseInt(req.query.courseId, 10) : null,
      classId: req.query.classId ? parseInt(req.query.classId, 10) : null,
      semesterId: req.query.semesterId ? parseInt(req.query.semesterId, 10) : null,
      subjectType: req.query.subjectType || null,
      search: req.query.search,
      isActive: req.query.isActive,
    }),
  });
});
const createSubject = asyncHandler(async (req, res) => {
  const hodDeptId = assertHodDeptAccess(req, req.body.departmentId ?? null);
  const payload = hodDeptId ? { ...req.body, departmentId: hodDeptId } : req.body;
  const created = await academicRepo.createSubject(req.tenant.collegeId, payload);
  await auditAcademic(req, 'CREATE_SUBJECT', 'Subjects', created.SubjectId, payload);
  return sendCreated(res, created, 'Subject created');
});
const updateSubject = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await assertHodOwnsRecord(req, 'Subjects', 'SubjectId', id);
  assertHodDeptAccess(req, req.body.departmentId ?? null);
  const updated = await academicRepo.updateSubject(req.tenant.collegeId, id, req.body);
  if (!updated) throw new NotFoundError('Subject not found');
  await auditAcademic(req, 'UPDATE_SUBJECT', 'Subjects', updated.SubjectId, req.body);
  return sendSuccess(res, { data: updated, message: 'Subject updated' });
});
const toggleSubjectStatus = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await assertHodOwnsRecord(req, 'Subjects', 'SubjectId', id);
  const updated = await academicRepo.toggleSubjectStatus(req.tenant.collegeId, id, req.body.isActive);
  if (!updated) throw new NotFoundError('Subject not found');
  await auditAcademic(req, 'TOGGLE_SUBJECT_STATUS', 'Subjects', id, { isActive: req.body.isActive });
  return sendSuccess(res, { data: updated, message: `Subject ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteSubject = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await assertHodOwnsRecord(req, 'Subjects', 'SubjectId', id);
  const ok = await academicRepo.deleteSubjectSafe(req.tenant.collegeId, id);
  if (!ok) throw new NotFoundError('Subject not found');
  await auditAcademic(req, 'DELETE_SUBJECT', 'Subjects', id);
  return sendSuccess(res, { message: 'Subject deleted' });
});

// --- Allocations, Timetables, Calendar, Holidays ---
const listAllocations = asyncHandler(async (req, res) => {
  const requestedDeptId = req.query.departmentId ? parseInt(req.query.departmentId, 10) : null;
  const hodDeptId = assertHodDeptAccess(req, requestedDeptId);
  return sendSuccess(res, {
    data: await academicRepo.listAllocations(req.tenant.collegeId, {
      staffId: req.query.staffId ? parseInt(req.query.staffId, 10) : null,
      classId: req.query.classId ? parseInt(req.query.classId, 10) : null,
      batchId: req.query.batchId ? parseInt(req.query.batchId, 10) : null,
      departmentId: hodDeptId || requestedDeptId,
      courseId: req.query.courseId ? parseInt(req.query.courseId, 10) : null,
    }),
  });
});
const createAllocation = asyncHandler(async (req, res) => {
  const created = await academicRepo.createAllocation(req.tenant.collegeId, req.body);
  await auditAcademic(req, 'CREATE_ALLOCATION', 'StaffSubjectAllocations', created.AllocationId, req.body);
  return sendCreated(res, created, 'Staff subject allocation created');
});
const deleteAllocation = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const ok = await academicRepo.softDeleteEntity(req.tenant.collegeId, 'DELETE_ALLOCATION', 'AllocationId', id);
  if (!ok) throw new NotFoundError('Allocation not found');
  await auditAcademic(req, 'DELETE_ALLOCATION', 'StaffSubjectAllocations', id);
  return sendSuccess(res, { message: 'Allocation removed' });
});

const listTimetables = asyncHandler(async (req, res) => sendSuccess(res, {
  data: await academicRepo.listTimetables(req.tenant.collegeId, {
    classId: req.query.classId ? parseInt(req.query.classId, 10) : null,
    sectionId: req.query.sectionId ? parseInt(req.query.sectionId, 10) : null,
    staffId: req.query.staffId ? parseInt(req.query.staffId, 10) : null,
    batchId: req.query.batchId ? parseInt(req.query.batchId, 10) : null,
  }),
}));
const createTimetable = asyncHandler(async (req, res) => {
  const created = await academicRepo.createTimetable(req.tenant.collegeId, req.body);
  await auditAcademic(req, 'CREATE_TIMETABLE', 'Timetables', created.TimetableId, req.body);
  return sendCreated(res, created, 'Timetable slot created');
});
const updateTimetable = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const updated = await academicRepo.updateTimetable(req.tenant.collegeId, id, req.body);
  if (!updated) throw new NotFoundError('Timetable slot not found');
  await auditAcademic(req, 'UPDATE_TIMETABLE', 'Timetables', id, req.body);
  return sendSuccess(res, { data: updated, message: 'Timetable slot updated' });
});
const deleteTimetable = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const ok = await academicRepo.softDeleteEntity(req.tenant.collegeId, 'DELETE_TIMETABLE', 'TimetableId', id);
  if (!ok) throw new NotFoundError('Timetable slot not found');
  await auditAcademic(req, 'DELETE_TIMETABLE', 'Timetables', id);
  return sendSuccess(res, { message: 'Timetable slot deleted' });
});

const listCalendar = asyncHandler(async (req, res) => sendSuccess(res, { data: await academicRepo.listCalendar(req.tenant.collegeId) }));
const createCalendarEvent = asyncHandler(async (req, res) => {
  const created = await academicRepo.createCalendarEvent(req.tenant.collegeId, req.body);
  await auditAcademic(req, 'CREATE_CALENDAR_EVENT', 'AcademicCalendar', created.CalendarId, req.body);
  return sendCreated(res, created, 'Calendar event created');
});
const updateCalendarEvent = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const updated = await academicRepo.updateCalendarEvent(req.tenant.collegeId, id, req.body);
  if (!updated) throw new NotFoundError('Calendar event not found');
  await auditAcademic(req, 'UPDATE_CALENDAR_EVENT', 'AcademicCalendar', id, req.body);
  return sendSuccess(res, { data: updated, message: 'Calendar event updated' });
});
const deleteCalendarEvent = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const ok = await academicRepo.softDeleteEntity(req.tenant.collegeId, 'DELETE_CALENDAR', 'CalendarId', id);
  if (!ok) throw new NotFoundError('Calendar event not found');
  await auditAcademic(req, 'DELETE_CALENDAR_EVENT', 'AcademicCalendar', id);
  return sendSuccess(res, { message: 'Calendar event deleted' });
});

const listHolidays = asyncHandler(async (req, res) => sendSuccess(res, { data: await academicRepo.listHolidays(req.tenant.collegeId) }));
const createHoliday = asyncHandler(async (req, res) => {
  const created = await academicRepo.createHoliday(req.tenant.collegeId, req.body);
  await auditAcademic(req, 'CREATE_HOLIDAY', 'Holidays', created.HolidayId, req.body);
  return sendCreated(res, created, 'Holiday created');
});
const updateHoliday = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const updated = await academicRepo.updateHoliday(req.tenant.collegeId, id, req.body);
  if (!updated) throw new NotFoundError('Holiday not found');
  await auditAcademic(req, 'UPDATE_HOLIDAY', 'Holidays', id, req.body);
  return sendSuccess(res, { data: updated, message: 'Holiday updated' });
});
const deleteHoliday = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const ok = await academicRepo.softDeleteEntity(req.tenant.collegeId, 'DELETE_HOLIDAY', 'HolidayId', id);
  if (!ok) throw new NotFoundError('Holiday not found');
  await auditAcademic(req, 'DELETE_HOLIDAY', 'Holidays', id);
  return sendSuccess(res, { message: 'Holiday deleted' });
});
const listHodCandidates = asyncHandler(async (req, res) => sendSuccess(res, { data: await academicRepo.listHodCandidates(req.tenant.collegeId) }));

module.exports = {
  listSessions, createSession, updateSession, setCurrentSession, toggleSessionStatus, deleteSession,
  listDepartments, createDepartment, updateDepartment, toggleDepartmentStatus, deleteDepartment,
  listCourses, createCourse, updateCourse, toggleCourseStatus, deleteCourse,
  listClasses, createClass, updateClass, toggleClassStatus, deleteClass,
  listSemesters, createSemester, updateSemester, toggleSemesterStatus, deleteSemester,
  listSections, createSection, updateSection, toggleSectionStatus, deleteSection,
  listSubjects, createSubject, updateSubject, toggleSubjectStatus, deleteSubject,
  listAllocations, createAllocation, deleteAllocation,
  listTimetables, createTimetable, updateTimetable, deleteTimetable,
  listCalendar, createCalendarEvent, updateCalendarEvent, deleteCalendarEvent,
  listHolidays, createHoliday, updateHoliday, deleteHoliday,
  listHodCandidates,
};
