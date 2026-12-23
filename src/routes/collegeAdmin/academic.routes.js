const express = require('express');
const multer = require('multer');
const ctrl = require('../../controllers/collegeAdmin/academic.controller');
const mastersCtrl = require('../../controllers/collegeAdmin/academicMasters.controller');
const bulkCtrl = require('../../controllers/collegeAdmin/academicBulk.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission, requireUserTypes } = require('../../middleware/permission.middleware');
const { validate } = require('../../middleware/validate.middleware');
const {
  sessionSchema,
  departmentSchema,
  courseSchema,
  classSchema,
  semesterSchema,
  sectionSchema,
  subjectSchema,
  statusToggleSchema,
} = require('../../validators/academic.validator');
const { MODULE_CODES, USER_TYPES } = require('../../config/constants');

const memoryUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const router = express.Router();
router.use(
  authenticate,
  enforceCollegeIsolation,
  requireUserTypes([USER_TYPES.COLLEGE_ADMIN, USER_TYPES.HOD, USER_TYPES.STAFF, USER_TYPES.CUSTOM]),
  requireModule(MODULE_CODES.ACADEMIC)
);

// Academic Sessions
router.get('/sessions', requirePermission('ACADEMIC.VIEW'), ctrl.listSessions);
router.post('/sessions', requirePermission('ACADEMIC.ADD'), validate(sessionSchema), ctrl.createSession);
router.put('/sessions/:id', requirePermission('ACADEMIC.EDIT'), validate(sessionSchema), ctrl.updateSession);
router.patch('/sessions/:id/current', requirePermission('ACADEMIC.EDIT'), ctrl.setCurrentSession);
router.patch('/sessions/:id/status', requirePermission('ACADEMIC.EDIT'), validate(statusToggleSchema), ctrl.toggleSessionStatus);
router.delete('/sessions/:id', requirePermission('ACADEMIC.DELETE'), ctrl.deleteSession);

// Departments & HOD candidates
router.get('/hod-candidates', requirePermission('ACADEMIC.VIEW'), ctrl.listHodCandidates);
router.get('/departments', requirePermission('ACADEMIC.VIEW'), ctrl.listDepartments);
router.post('/departments', requirePermission('ACADEMIC.ADD'), validate(departmentSchema), ctrl.createDepartment);
router.put('/departments/:id', requirePermission('ACADEMIC.EDIT'), validate(departmentSchema), ctrl.updateDepartment);
router.patch('/departments/:id/status', requirePermission('ACADEMIC.EDIT'), validate(statusToggleSchema), ctrl.toggleDepartmentStatus);
router.delete('/departments/:id', requirePermission('ACADEMIC.DELETE'), ctrl.deleteDepartment);

// Courses
router.get('/courses', requirePermission('ACADEMIC.VIEW'), ctrl.listCourses);
router.post('/courses', requirePermission('ACADEMIC.ADD'), validate(courseSchema), ctrl.createCourse);
router.put('/courses/:id', requirePermission('ACADEMIC.EDIT'), validate(courseSchema), ctrl.updateCourse);
router.patch('/courses/:id/status', requirePermission('ACADEMIC.EDIT'), validate(statusToggleSchema), ctrl.toggleCourseStatus);
router.delete('/courses/:id', requirePermission('ACADEMIC.DELETE'), ctrl.deleteCourse);

// Classes
router.get('/classes', requirePermission('ACADEMIC.VIEW'), ctrl.listClasses);
router.post('/classes', requirePermission('ACADEMIC.ADD'), validate(classSchema), ctrl.createClass);
router.put('/classes/:id', requirePermission('ACADEMIC.EDIT'), validate(classSchema), ctrl.updateClass);
router.patch('/classes/:id/status', requirePermission('ACADEMIC.EDIT'), validate(statusToggleSchema), ctrl.toggleClassStatus);
router.delete('/classes/:id', requirePermission('ACADEMIC.DELETE'), ctrl.deleteClass);

// Semesters
router.get('/semesters', requirePermission('ACADEMIC.VIEW'), ctrl.listSemesters);
router.post('/semesters', requirePermission('ACADEMIC.ADD'), validate(semesterSchema), ctrl.createSemester);
router.put('/semesters/:id', requirePermission('ACADEMIC.EDIT'), validate(semesterSchema), ctrl.updateSemester);
router.patch('/semesters/:id/status', requirePermission('ACADEMIC.EDIT'), validate(statusToggleSchema), ctrl.toggleSemesterStatus);
router.delete('/semesters/:id', requirePermission('ACADEMIC.DELETE'), ctrl.deleteSemester);

// Sections
router.get('/sections', requirePermission('ACADEMIC.VIEW'), ctrl.listSections);
router.post('/sections', requirePermission('ACADEMIC.ADD'), validate(sectionSchema), ctrl.createSection);
router.put('/sections/:id', requirePermission('ACADEMIC.EDIT'), validate(sectionSchema), ctrl.updateSection);
router.patch('/sections/:id/status', requirePermission('ACADEMIC.EDIT'), validate(statusToggleSchema), ctrl.toggleSectionStatus);
router.delete('/sections/:id', requirePermission('ACADEMIC.DELETE'), ctrl.deleteSection);

// Subjects
router.get('/subjects', requirePermission('ACADEMIC.VIEW'), ctrl.listSubjects);
router.post('/subjects', requirePermission('ACADEMIC.ADD'), validate(subjectSchema), ctrl.createSubject);
router.put('/subjects/:id', requirePermission('ACADEMIC.EDIT'), validate(subjectSchema), ctrl.updateSubject);
router.patch('/subjects/:id/status', requirePermission('ACADEMIC.EDIT'), validate(statusToggleSchema), ctrl.toggleSubjectStatus);
router.delete('/subjects/:id', requirePermission('ACADEMIC.DELETE'), ctrl.deleteSubject);

// Staff Subject Allocations
router.get('/allocations', requirePermission('ACADEMIC.VIEW'), ctrl.listAllocations);
router.post('/allocations', requirePermission('ACADEMIC.ASSIGN'), ctrl.createAllocation);
router.delete('/allocations/:id', requirePermission('ACADEMIC.DELETE'), ctrl.deleteAllocation);

// Timetables, Calendar & Holidays
router.get('/timetables', requirePermission('ACADEMIC.VIEW'), ctrl.listTimetables);
router.post('/timetables', requirePermission('ACADEMIC.ADD'), ctrl.createTimetable);
router.put('/timetables/:id', requirePermission('ACADEMIC.EDIT'), ctrl.updateTimetable);
router.delete('/timetables/:id', requirePermission('ACADEMIC.DELETE'), ctrl.deleteTimetable);

router.get('/calendar', requirePermission('ACADEMIC.VIEW'), ctrl.listCalendar);
router.post('/calendar', requirePermission('ACADEMIC.ADD'), ctrl.createCalendarEvent);
router.put('/calendar/:id', requirePermission('ACADEMIC.EDIT'), ctrl.updateCalendarEvent);
router.delete('/calendar/:id', requirePermission('ACADEMIC.DELETE'), ctrl.deleteCalendarEvent);

router.get('/holidays', requirePermission('ACADEMIC.VIEW'), ctrl.listHolidays);
router.post('/holidays', requirePermission('ACADEMIC.ADD'), ctrl.createHoliday);
router.put('/holidays/:id', requirePermission('ACADEMIC.EDIT'), ctrl.updateHoliday);
router.delete('/holidays/:id', requirePermission('ACADEMIC.DELETE'), ctrl.deleteHoliday);

// Academic Masters Excel Bulk Import & Export
router.get('/export-excel/:entity', requirePermission(['ACADEMIC.EXPORT', 'ACADEMIC.VIEW']), bulkCtrl.exportAcademicExcel);
router.post('/bulk-import/:entity', requirePermission('ACADEMIC.ADD'), memoryUpload.single('file'), bulkCtrl.bulkImportAcademicExcel);

// Unified 26-Master Academic Registry + Batch Student Directory
router.get('/masters-catalog', requirePermission('ACADEMIC.VIEW'), mastersCtrl.getCatalog);
router.get('/batches/:batchId/students', requirePermission('ACADEMIC.VIEW'), mastersCtrl.listBatchStudents);
router.get('/masters/:masterKey', requirePermission('ACADEMIC.VIEW'), mastersCtrl.listMasterRecords);
router.post('/masters/:masterKey', requirePermission('ACADEMIC.ADD'), mastersCtrl.createMasterRecord);
router.put('/masters/:masterKey/:id', requirePermission('ACADEMIC.EDIT'), mastersCtrl.updateMasterRecord);
router.patch('/masters/:masterKey/:id/status', requirePermission('ACADEMIC.EDIT'), validate(statusToggleSchema), mastersCtrl.toggleMasterStatus);
router.delete('/masters/:masterKey/:id', requirePermission('ACADEMIC.DELETE'), mastersCtrl.deleteMasterRecord);

module.exports = router;
