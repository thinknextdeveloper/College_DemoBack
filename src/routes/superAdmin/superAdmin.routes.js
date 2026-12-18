const express = require('express');
const ctrl = require('../../controllers/superAdmin/superAdmin.controller');
const smtpCtrl = require('../../controllers/superAdmin/smtp.controller');
const rbacCtrl = require('../../controllers/collegeAdmin/rbac.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { requireSuperAdmin } = require('../../middleware/tenant.middleware');
const { validate } = require('../../middleware/validate.middleware');
const {
  createCollegeSchema,
  updateCollegeSchema,
  createCollegeAdminSchema,
  updateModulesSchema,
  resetPasswordSchema,
} = require('../../validators/superAdmin.validator');
const { saveSmtpConfigSchema, sendTestEmailSchema } = require('../../validators/smtp.validator');

const router = express.Router();
router.use(authenticate, requireSuperAdmin);

router.get('/dashboard', ctrl.getDashboardOverview);
router.get('/colleges', ctrl.listColleges);
router.post('/colleges', validate(createCollegeSchema), ctrl.createCollege);
router.get('/colleges/:collegeId', ctrl.getCollegeById);
router.put('/colleges/:collegeId', validate(updateCollegeSchema), ctrl.updateCollege);
router.patch('/colleges/:collegeId/status', ctrl.toggleCollegeStatus);
router.delete('/colleges/:collegeId', ctrl.deleteCollege);
router.post('/colleges/:collegeId/admins', validate(createCollegeAdminSchema), ctrl.createCollegeAdmin);
router.get('/colleges/:collegeId/modules', ctrl.getCollegeModules);
router.put('/colleges/:collegeId/modules', validate(updateModulesSchema), ctrl.updateCollegeModules);

router.get('/users', ctrl.listGlobalUsers);
router.post('/users/:userId/reset-password', validate(resetPasswordSchema), ctrl.resetUserPassword);
router.get('/roles/permissions-catalog', rbacCtrl.getPermissionsCatalog);
router.get('/activity-logs', ctrl.listActivityLogs);
router.get('/login-history', ctrl.listLoginHistory);
router.get('/backups', ctrl.listBackups);
router.post('/backups', ctrl.triggerBackup);
router.get('/reports/colleges', ctrl.getCollegeWiseReports);
router.get('/email-logs', ctrl.listEmailLogs);

// Super Admin SMTP Manager (AES-256-GCM encrypted credentials)
router.get('/smtp-configs', smtpCtrl.listConfigs);
router.post('/smtp-configs', validate(saveSmtpConfigSchema), smtpCtrl.createConfig);
router.put('/smtp-configs/:id', validate(saveSmtpConfigSchema), smtpCtrl.updateConfig);
router.patch('/smtp-configs/:id/default', smtpCtrl.setDefaultConfig);
router.patch('/smtp-configs/:id/status', smtpCtrl.toggleEnabled);
router.delete('/smtp-configs/:id', smtpCtrl.deleteConfig);
router.post('/smtp-configs/:id/test-connection', smtpCtrl.testConnection);
router.post('/smtp-configs/:id/send-test', validate(sendTestEmailSchema), smtpCtrl.sendTestEmail);

module.exports = router;
