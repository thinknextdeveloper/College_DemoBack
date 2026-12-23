const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/student.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission, requireUserTypes } = require('../../middleware/permission.middleware');
const { MODULE_CODES, USER_TYPES } = require('../../config/constants');

const router = express.Router();
router.use(
  authenticate,
  enforceCollegeIsolation,
  requireUserTypes([USER_TYPES.COLLEGE_ADMIN, USER_TYPES.HOD, USER_TYPES.STAFF, USER_TYPES.CUSTOM]),
  requireModule(MODULE_CODES.STUDENT)
);

router.get('/', requirePermission('STUDENT.VIEW'), ctrl.listStudents);
router.post('/', requirePermission('STUDENT.ADD'), ctrl.createStudent);
router.get('/:id', requirePermission('STUDENT.VIEW'), ctrl.getStudent);
router.put('/:id', requirePermission('STUDENT.EDIT'), ctrl.updateStudent);
router.post('/:id/promote', requirePermission('STUDENT.EDIT'), ctrl.promoteOrTransfer);
router.post('/:id/documents', requirePermission('STUDENT.EDIT'), ctrl.addDocument);
router.post('/:id/restore', requirePermission('STUDENT.EDIT'), ctrl.restoreStudent);
router.delete('/:id', requirePermission('STUDENT.DELETE'), ctrl.deleteStudent);

module.exports = router;
