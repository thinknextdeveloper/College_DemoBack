const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/assignment.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission } = require('../../middleware/permission.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { createAssignmentSchema } = require('../../validators/erpModules.validator');
const { MODULE_CODES } = require('../../config/constants');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation, requireModule(MODULE_CODES.ASSIGNMENT));

router.get('/', requirePermission('ASSIGNMENT.VIEW'), ctrl.listAssignments);
router.post('/', requirePermission('ASSIGNMENT.ADD'), validate(createAssignmentSchema), ctrl.createAssignment);
router.get('/:id/submissions', requirePermission('ASSIGNMENT.VIEW'), ctrl.listSubmissions);
router.patch('/submissions/:submissionId/grade', requirePermission('ASSIGNMENT.EDIT'), ctrl.gradeSubmission);
router.delete('/:id', requirePermission('ASSIGNMENT.DELETE'), ctrl.deleteAssignment);

module.exports = router;
