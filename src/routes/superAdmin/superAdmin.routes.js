const express = require('express');
const ctrl = require('../../controllers/superAdmin/superAdmin.controller');
const smtpCtrl = require('../../controllers/superAdmin/smtp.controller');
const rbacCtrl = require('../../controllers/collegeAdmin/rbac.controller');
const studentLoginCtrl = require('../../controllers/collegeAdmin/studentLogin.controller');
const reportCtrl = require('../../controllers/collegeAdmin/report.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { requireSuperAdmin } = require('../../middleware/tenant.middleware');
const { validate } = require('../../middleware/validate.middleware');
const {
  createCollegeSchema,
  updateCollegeSchema,
  createCollegeAdminSchema,
  updateCollegeAdminSchema,
  updateCollegeAdminStatusSchema,
  updateModulesSchema,
  resetPasswordSchema,
  createGlobalUserSchema,
  updateGlobalUserSchema,
  updateGlobalUserStatusSchema,
} = require('../../validators/superAdmin.validator');
const { saveSmtpConfigSchema, sendTestEmailSchema } = require('../../validators/smtp.validator');

const router = express.Router();
router.use(authenticate, requireSuperAdmin);

const setGlobalSuperAdminTenant = (req, _res, next) => {
  req.tenant = { collegeId: null, isSuperAdmin: true };
  return next();
};

router.get('/dashboard', ctrl.getDashboardOverview);
router.get('/colleges', ctrl.listColleges);
router.post('/colleges', validate(createCollegeSchema), ctrl.createCollege);
router.get('/colleges/:collegeId', ctrl.getCollegeById);
router.put('/colleges/:collegeId', validate(updateCollegeSchema), ctrl.updateCollege);
router.patch('/colleges/:collegeId/status', ctrl.toggleCollegeStatus);
router.delete('/colleges/:collegeId', ctrl.deleteCollege);
router.get('/colleges/:collegeId/admins', ctrl.listCollegeAdmins);
router.post('/colleges/:collegeId/admins', validate(createCollegeAdminSchema), ctrl.createCollegeAdmin);
router.put('/colleges/:collegeId/admins/:userId', validate(updateCollegeAdminSchema), ctrl.updateCollegeAdmin);
router.patch('/colleges/:collegeId/admins/:userId/status', validate(updateCollegeAdminStatusSchema), ctrl.updateCollegeAdminStatus);
router.post('/colleges/:collegeId/admins/:userId/reset-password', validate(resetPasswordSchema), ctrl.resetCollegeAdminPassword);
router.get('/colleges/:collegeId/modules', ctrl.getCollegeModules);
router.put('/colleges/:collegeId/modules', validate(updateModulesSchema), ctrl.updateCollegeModules);

router.get('/users/filter-options', ctrl.getGlobalUserFilterOptions);
router.get('/users', ctrl.listGlobalUsers);
router.post('/users', validate(createGlobalUserSchema), ctrl.createGlobalUser);
router.get('/users/:userId', ctrl.getGlobalUserById);
router.put('/users/:userId', validate(updateGlobalUserSchema), ctrl.updateGlobalUser);
router.patch('/users/:userId/status', validate(updateGlobalUserStatusSchema), ctrl.updateGlobalUserStatus);
router.post('/users/:userId/reset-password', validate(resetPasswordSchema), ctrl.resetUserPassword);
router.get('/users/:userId/sessions', ctrl.listUserSessions);
router.delete('/users/:userId/sessions', ctrl.revokeAllUserSessions);
router.delete('/users/:userId/sessions/:sessionId', ctrl.revokeUserSession);
router.get('/users/:userId/login-history', ctrl.getUserLoginHistory);

// Reuse existing RBAC controllers (Super Admin global scope)
router.get('/users/:userId/permissions', setGlobalSuperAdminTenant, rbacCtrl.getUserOverrides);
router.put('/users/:userId/permissions', setGlobalSuperAdminTenant, rbacCtrl.updateUserOverrides);
router.get('/roles', setGlobalSuperAdminTenant, rbacCtrl.listRoles);
router.get('/roles/permissions-catalog', rbacCtrl.getPermissionsCatalog);
router.get('/roles/:roleId/permissions', setGlobalSuperAdminTenant, rbacCtrl.getRolePermissions);
router.get('/roles/permission-history', setGlobalSuperAdminTenant, rbacCtrl.getPermissionHistory);

// Reuse existing Student Bulk Login controllers scoped by selected collegeId
router.get('/colleges/:collegeId/student-logins', ctrl.bindCollegeTenantForSuperAdmin, studentLoginCtrl.listStudentLogins);
router.get('/colleges/:collegeId/student-logins/batches', ctrl.bindCollegeTenantForSuperAdmin, studentLoginCtrl.getBatchOptions);
router.post('/colleges/:collegeId/student-logins/preview', ctrl.bindCollegeTenantForSuperAdmin, studentLoginCtrl.previewBulkOperation);
router.post('/colleges/:collegeId/student-logins/bulk-generate', ctrl.bindCollegeTenantForSuperAdmin, studentLoginCtrl.bulkGenerateLogins);
router.post('/colleges/:collegeId/student-logins/bulk-reset', ctrl.bindCollegeTenantForSuperAdmin, studentLoginCtrl.bulkResetPasswords);
router.post('/colleges/:collegeId/student-logins/export-audit', ctrl.bindCollegeTenantForSuperAdmin, studentLoginCtrl.recordExportAudit);
router.post('/colleges/:collegeId/student-logins/export-excel', ctrl.bindCollegeTenantForSuperAdmin, studentLoginCtrl.exportCredentialsExcel);

router.get('/activity-logs', ctrl.listActivityLogs);
router.get('/login-history', ctrl.listLoginHistory);
router.get('/backups', ctrl.listBackups);
router.post('/backups', ctrl.triggerBackup);
router.get('/reports/colleges', ctrl.getCollegeWiseReports);
router.get('/reports/:type', reportCtrl.getGlobalReportData);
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
