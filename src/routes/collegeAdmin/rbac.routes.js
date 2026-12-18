const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/rbac.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission } = require('../../middleware/permission.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { createRoleSchema } = require('../../validators/erpModules.validator');
const { MODULE_CODES } = require('../../config/constants');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation, requireModule(MODULE_CODES.RBAC));

router.get('/permissions', requirePermission('RBAC.VIEW'), ctrl.getPermissionsCatalog);
router.get('/roles', requirePermission('RBAC.VIEW'), ctrl.listRoles);
router.post('/roles', requirePermission('RBAC.ADD'), validate(createRoleSchema), ctrl.createRole);
router.put('/roles/:roleId', requirePermission('RBAC.EDIT'), ctrl.updateRole);
router.delete('/roles/:roleId', requirePermission('RBAC.DELETE'), ctrl.deleteRole);
router.get('/roles/:roleId/permissions', requirePermission('RBAC.VIEW'), ctrl.getRolePermissions);
router.put('/roles/:roleId/permissions', requirePermission('RBAC.ASSIGN'), ctrl.updateRolePermissions);
router.get('/users/:userId/permissions', requirePermission('RBAC.VIEW'), ctrl.getUserOverrides);
router.put('/users/:userId/permissions', requirePermission('RBAC.ASSIGN'), ctrl.updateUserOverrides);
router.get('/history', requirePermission('RBAC.VIEW'), ctrl.getPermissionHistory);

module.exports = router;
