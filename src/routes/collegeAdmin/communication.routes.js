const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/communication.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission } = require('../../middleware/permission.middleware');
const { MODULE_CODES } = require('../../config/constants');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation, requireModule(MODULE_CODES.COMMUNICATION));

router.get('/notices', requirePermission('COMMUNICATION.VIEW'), ctrl.listNotices);
router.post('/notices', requirePermission('COMMUNICATION.ADD'), ctrl.createNotice);
router.get('/leaves', requirePermission('COMMUNICATION.VIEW'), ctrl.listLeaves);
router.patch('/leaves/:id/decision', requirePermission(['COMMUNICATION.APPROVE', 'COMMUNICATION.REJECT']), ctrl.decideLeave);
router.get('/email-logs', requirePermission('COMMUNICATION.VIEW'), ctrl.listEmailLogs);

module.exports = router;
