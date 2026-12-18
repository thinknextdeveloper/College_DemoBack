const asyncHandler = require('../../utils/asyncHandler');
const academicRepo = require('../../repositories/academic.repository');
const auditRepo = require('../../repositories/audit.repository');
const { sendSuccess, sendCreated } = require('../../utils/apiResponse');
const { NotFoundError } = require('../../utils/appError');
const { MODULE_CODES } = require('../../config/constants');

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
  return sendSuccess(res, { data: updated, message: `Session ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteSession = asyncHandler(async (req, res) => {
  const ok = await academicRepo.deleteSessionSafe(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Academic session not found');
  return sendSuccess(res, { message: 'Academic session deleted' });
});

// --- Departments ---
const listDepartments = asyncHandler(async (req, res) => sendSuccess(res, {
  data: await academicRepo.listDepartments(req.tenant.collegeId, { search: req.query.search, isActive: req.query.isActive }),
}));
const createDepartment = asyncHandler(async (req, res) => {
  const created = await academicRepo.createDepartment(req.tenant.collegeId, req.body);
  await auditAcademic(req, 'CREATE_DEPARTMENT', 'Departments', created.DepartmentId, req.body);
  return sendCreated(res, created, 'Department created');
});
const updateDepartment = asyncHandler(async (req, res) => {
  const updated = await academicRepo.updateDepartment(req.tenant.collegeId, parseInt(req.params.id, 10), req.body);
  if (!updated) throw new NotFoundError('Department not found');
  await auditAcademic(req, 'UPDATE_DEPARTMENT', 'Departments', updated.DepartmentId, req.body);
  return sendSuccess(res, { data: updated, message: 'Department updated' });
});
const toggleDepartmentStatus = asyncHandler(async (req, res) => {
  const updated = await academicRepo.toggleDepartmentStatus(req.tenant.collegeId, parseInt(req.params.id, 10), req.body.isActive);
  if (!updated) throw new NotFoundError('Department not found');
  return sendSuccess(res, { data: updated, message: `Department ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteDepartment = asyncHandler(async (req, res) => {
  const ok = await academicRepo.deleteDepartmentSafe(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Department not found');
  return sendSuccess(res, { message: 'Department deleted' });
});

// --- Courses ---
const listCourses = asyncHandler(async (req, res) => sendSuccess(res, {
  data: await academicRepo.listCourses(req.tenant.collegeId, {
    departmentId: req.query.departmentId ? parseInt(req.query.departmentId, 10) : null,
    search: req.query.search,
    isActive: req.query.isActive,
  }),
}));
const createCourse = asyncHandler(async (req, res) => {
  const created = await academicRepo.createCourse(req.tenant.collegeId, req.body);
  await auditAcademic(req, 'CREATE_COURSE', 'Courses', created.CourseId, req.body);
  return sendCreated(res, created, 'Course created');
});
const updateCourse = asyncHandler(async (req, res) => {
  const updated = await academicRepo.updateCourse(req.tenant.collegeId, parseInt(req.params.id, 10), req.body);
  if (!updated) throw new NotFoundError('Course not found');
  await auditAcademic(req, 'UPDATE_COURSE', 'Courses', updated.CourseId, req.body);
  return sendSuccess(res, { data: updated, message: 'Course updated' });
});
const toggleCourseStatus = asyncHandler(async (req, res) => {
  const updated = await academicRepo.toggleCourseStatus(req.tenant.collegeId, parseInt(req.params.id, 10), req.body.isActive);
  if (!updated) throw new NotFoundError('Course not found');
  return sendSuccess(res, { data: updated, message: `Course ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteCourse = asyncHandler(async (req, res) => {
  const ok = await academicRepo.deleteCourseSafe(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Course not found');
  return sendSuccess(res, { message: 'Course deleted' });
});

// --- Classes ---
const listClasses = asyncHandler(async (req, res) => sendSuccess(res, {
  data: await academicRepo.listClasses(req.tenant.collegeId, {
    departmentId: req.query.departmentId ? parseInt(req.query.departmentId, 10) : null,
    courseId: req.query.courseId ? parseInt(req.query.courseId, 10) : null,
    sessionId: req.query.sessionId ? parseInt(req.query.sessionId, 10) : null,
    search: req.query.search,
    isActive: req.query.isActive,
  }),
}));
const createClass = asyncHandler(async (req, res) => {
  const created = await academicRepo.createClass(req.tenant.collegeId, req.body);
  await auditAcademic(req, 'CREATE_CLASS', 'Classes', created.ClassId, req.body);
  return sendCreated(res, created, 'Class created');
});
const updateClass = asyncHandler(async (req, res) => {
  const updated = await academicRepo.updateClass(req.tenant.collegeId, parseInt(req.params.id, 10), req.body);
  if (!updated) throw new NotFoundError('Class not found');
  await auditAcademic(req, 'UPDATE_CLASS', 'Classes', updated.ClassId, req.body);
  return sendSuccess(res, { data: updated, message: 'Class updated' });
});
const toggleClassStatus = asyncHandler(async (req, res) => {
  const updated = await academicRepo.toggleClassStatus(req.tenant.collegeId, parseInt(req.params.id, 10), req.body.isActive);
  if (!updated) throw new NotFoundError('Class not found');
  return sendSuccess(res, { data: updated, message: `Class ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteClass = asyncHandler(async (req, res) => {
  const ok = await academicRepo.deleteClassSafe(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Class not found');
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
  const updated = await academicRepo.toggleSemesterStatus(req.tenant.collegeId, parseInt(req.params.id, 10), req.body.isActive);
  if (!updated) throw new NotFoundError('Semester not found');
  return sendSuccess(res, { data: updated, message: `Semester ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteSemester = asyncHandler(async (req, res) => {
  const ok = await academicRepo.deleteSemesterSafe(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Semester not found');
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
  const updated = await academicRepo.toggleSectionStatus(req.tenant.collegeId, parseInt(req.params.id, 10), req.body.isActive);
  if (!updated) throw new NotFoundError('Section not found');
  return sendSuccess(res, { data: updated, message: `Section ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteSection = asyncHandler(async (req, res) => {
  const ok = await academicRepo.deleteSectionSafe(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Section not found');
  return sendSuccess(res, { message: 'Section deleted' });
});

// --- Subjects ---
const listSubjects = asyncHandler(async (req, res) => sendSuccess(res, {
  data: await academicRepo.listSubjects(req.tenant.collegeId, {
    departmentId: req.query.departmentId ? parseInt(req.query.departmentId, 10) : null,
    courseId: req.query.courseId ? parseInt(req.query.courseId, 10) : null,
    classId: req.query.classId ? parseInt(req.query.classId, 10) : null,
    semesterId: req.query.semesterId ? parseInt(req.query.semesterId, 10) : null,
    subjectType: req.query.subjectType || null,
    search: req.query.search,
    isActive: req.query.isActive,
  }),
}));
const createSubject = asyncHandler(async (req, res) => {
  const created = await academicRepo.createSubject(req.tenant.collegeId, req.body);
  await auditAcademic(req, 'CREATE_SUBJECT', 'Subjects', created.SubjectId, req.body);
  return sendCreated(res, created, 'Subject created');
});
const updateSubject = asyncHandler(async (req, res) => {
  const updated = await academicRepo.updateSubject(req.tenant.collegeId, parseInt(req.params.id, 10), req.body);
  if (!updated) throw new NotFoundError('Subject not found');
  await auditAcademic(req, 'UPDATE_SUBJECT', 'Subjects', updated.SubjectId, req.body);
  return sendSuccess(res, { data: updated, message: 'Subject updated' });
});
const toggleSubjectStatus = asyncHandler(async (req, res) => {
  const updated = await academicRepo.toggleSubjectStatus(req.tenant.collegeId, parseInt(req.params.id, 10), req.body.isActive);
  if (!updated) throw new NotFoundError('Subject not found');
  return sendSuccess(res, { data: updated, message: `Subject ${req.body.isActive ? 'activated' : 'deactivated'}` });
});
const deleteSubject = asyncHandler(async (req, res) => {
  const ok = await academicRepo.deleteSubjectSafe(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Subject not found');
  return sendSuccess(res, { message: 'Subject deleted' });
});

// --- Allocations, Timetables, Calendar, Holidays ---
const listAllocations = asyncHandler(async (req, res) => sendSuccess(res, {
  data: await academicRepo.listAllocations(req.tenant.collegeId, {
    staffId: req.query.staffId ? parseInt(req.query.staffId, 10) : null,
    classId: req.query.classId ? parseInt(req.query.classId, 10) : null,
    batchId: req.query.batchId ? parseInt(req.query.batchId, 10) : null,
    departmentId: req.query.departmentId ? parseInt(req.query.departmentId, 10) : null,
    courseId: req.query.courseId ? parseInt(req.query.courseId, 10) : null,
  }),
}));
const createAllocation = asyncHandler(async (req, res) => sendCreated(res, await academicRepo.createAllocation(req.tenant.collegeId, req.body)));
const deleteAllocation = asyncHandler(async (req, res) => {
  const ok = await academicRepo.softDeleteEntity(req.tenant.collegeId, 'DELETE_ALLOCATION', 'AllocationId', parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Allocation not found');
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
const createTimetable = asyncHandler(async (req, res) => sendCreated(res, await academicRepo.createTimetable(req.tenant.collegeId, req.body)));
const deleteTimetable = asyncHandler(async (req, res) => {
  const ok = await academicRepo.softDeleteEntity(req.tenant.collegeId, 'DELETE_TIMETABLE', 'TimetableId', parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Timetable slot not found');
  return sendSuccess(res, { message: 'Timetable slot deleted' });
});

const listCalendar = asyncHandler(async (req, res) => sendSuccess(res, { data: await academicRepo.listCalendar(req.tenant.collegeId) }));
const createCalendarEvent = asyncHandler(async (req, res) => sendCreated(res, await academicRepo.createCalendarEvent(req.tenant.collegeId, req.body)));
const listHolidays = asyncHandler(async (req, res) => sendSuccess(res, { data: await academicRepo.listHolidays(req.tenant.collegeId) }));
const createHoliday = asyncHandler(async (req, res) => sendCreated(res, await academicRepo.createHoliday(req.tenant.collegeId, req.body)));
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
  listTimetables, createTimetable, deleteTimetable,
  listCalendar, createCalendarEvent,
  listHolidays, createHoliday,
  listHodCandidates,
};
