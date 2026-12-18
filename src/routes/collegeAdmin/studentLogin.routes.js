const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/studentLogin.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission, requireUserTypes } = require('../../middleware/permission.middleware');
const { MODULE_CODES, USER_TYPES } = require('../../config/constants');

const router = express.Router();

router.use(
  authenticate,
  enforceCollegeIsolation,
  requireModule(MODULE_CODES.STUDENT),
  requireUserTypes([USER_TYPES.COLLEGE_ADMIN, USER_TYPES.CUSTOM])
);

router.get('/', requirePermission('STUDENT.VIEW'), ctrl.listStudentLogins);
router.get('/batches', requirePermission('STUDENT.VIEW'), ctrl.getBatchOptions);
router.post('/preview', requirePermission('STUDENT.VIEW'), ctrl.previewBulkOperation);
router.post('/bulk-generate', requirePermission('STUDENT.EDIT'), ctrl.bulkGenerateLogins);
router.post('/bulk-reset', requirePermission('STUDENT.EDIT'), ctrl.bulkResetPasswords);
router.post('/export-audit', requirePermission('STUDENT.EXPORT'), ctrl.recordExportAudit);
router.post('/export-excel', requirePermission('STUDENT.EXPORT'), ctrl.exportCredentialsExcel);

module.exports = router;
