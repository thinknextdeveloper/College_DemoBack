const express = require('express');
const ctrl = require('../../controllers/staff/staffPanel.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireUserTypes, requirePermission } = require('../../middleware/permission.middleware');
const { USER_TYPES } = require('../../config/constants');

const router = express.Router();
router.use(
  authenticate,
  enforceCollegeIsolation,
  requireUserTypes([USER_TYPES.STAFF, USER_TYPES.HOD])
);

router.get('/dashboard', ctrl.getDashboard);
router.get('/hod-dashboard', requireUserTypes([USER_TYPES.HOD]), ctrl.getHodDashboard);
router.get('/students', requirePermission('STUDENT.VIEW'), ctrl.getMyStudents);
router.post('/attendance', requirePermission('ATTENDANCE.ADD'), ctrl.markAttendance);
router.post('/leaves', ctrl.applyLeave);

module.exports = router;
