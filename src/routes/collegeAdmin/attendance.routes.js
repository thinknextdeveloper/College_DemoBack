const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/attendance.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission } = require('../../middleware/permission.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { markAttendanceSchema } = require('../../validators/erpModules.validator');
const { MODULE_CODES } = require('../../config/constants');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation, requireModule(MODULE_CODES.ATTENDANCE));

router.get('/', requirePermission('ATTENDANCE.VIEW'), ctrl.listAttendance);
router.post('/students', requirePermission('ATTENDANCE.ADD'), validate(markAttendanceSchema), ctrl.markStudentAttendance);
router.post('/staff', requirePermission('ATTENDANCE.ADD'), ctrl.markStaffAttendance);
router.get('/summary', requirePermission('ATTENDANCE.VIEW'), ctrl.getSummary);
router.post('/low-alerts', requirePermission('ATTENDANCE.EDIT'), ctrl.sendLowAlerts);
router.get('/corrections', requirePermission('ATTENDANCE.VIEW'), ctrl.listCorrections);
router.post('/corrections', requirePermission('ATTENDANCE.ADD'), ctrl.requestCorrection);
router.patch('/corrections/:id/decision', requirePermission(['ATTENDANCE.APPROVE', 'ATTENDANCE.REJECT']), ctrl.decideCorrection);

module.exports = router;
