const express = require('express');
const ctrl = require('../../controllers/student/studentPanel.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireUserTypes } = require('../../middleware/permission.middleware');
const { USER_TYPES } = require('../../config/constants');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation, requireUserTypes([USER_TYPES.STUDENT]));

router.get('/dashboard', ctrl.getDashboard);
router.get('/assignments', ctrl.listMyAssignments);
router.post('/assignments/:assignmentId/submit', ctrl.submitAssignment);
router.get('/marksheet/pdf', ctrl.downloadMyMarksheet);
router.post('/leaves', ctrl.applyLeave);
router.post('/revaluation', ctrl.requestRevaluation);

module.exports = router;
