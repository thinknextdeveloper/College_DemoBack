const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/report.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission } = require('../../middleware/permission.middleware');
const { MODULE_CODES } = require('../../config/constants');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation, requireModule(MODULE_CODES.REPORTS));

router.get('/:type', requirePermission(['REPORTS.VIEW', 'REPORTS.EXPORT', 'REPORTS.PRINT']), ctrl.getReportData);

module.exports = router;
