const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/settings.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requirePermission } = require('../../middleware/permission.middleware');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation);

router.get('/', requirePermission('SETTINGS.VIEW'), ctrl.getSettings);
router.put('/', requirePermission('SETTINGS.EDIT'), ctrl.updateSettings);
router.get('/users', requirePermission('SETTINGS.VIEW'), ctrl.listCollegeUsers);
router.get('/custom-fields', requirePermission(['CUSTOM_FIELDS.VIEW', 'SETTINGS.VIEW', 'ENQUIRY.VIEW', 'REGISTRATION.VIEW', 'ADMISSION.VIEW', 'STUDENT.VIEW']), ctrl.listCustomFields);
router.post('/custom-fields', requirePermission(['CUSTOM_FIELDS.ADD', 'SETTINGS.EDIT']), ctrl.createCustomField);
router.put('/custom-fields/:customFieldId', requirePermission(['CUSTOM_FIELDS.EDIT', 'SETTINGS.EDIT']), ctrl.updateCustomField);
router.delete('/custom-fields/:customFieldId', requirePermission(['CUSTOM_FIELDS.DELETE', 'SETTINGS.EDIT']), ctrl.deleteCustomField);
router.get('/audit-logs', requirePermission('SETTINGS.VIEW'), ctrl.listCollegeAuditLogs);
router.get('/login-history', requirePermission('SETTINGS.VIEW'), ctrl.listCollegeLoginHistory);
router.get('/permission-history', requirePermission(['RBAC.VIEW', 'SETTINGS.VIEW']), ctrl.listCollegePermissionHistory);
router.get('/backups', requirePermission('SETTINGS.VIEW'), ctrl.listCollegeBackups);
router.post('/backups', requirePermission('SETTINGS.EXPORT'), ctrl.triggerCollegeBackup);

module.exports = router;
