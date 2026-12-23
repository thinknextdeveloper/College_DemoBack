const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/dashboard.controller');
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
  requireModule(MODULE_CODES.DASHBOARD)
);

router.get('/', requirePermission('DASHBOARD.VIEW'), ctrl.getDashboard);

module.exports = router;
