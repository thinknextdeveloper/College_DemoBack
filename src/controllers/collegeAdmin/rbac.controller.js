const asyncHandler = require('../../utils/asyncHandler');
const rbacRepo = require('../../repositories/rbac.repository');
const auditRepo = require('../../repositories/audit.repository');
const { withTransaction } = require('../../database/transaction');
const { sendSuccess, sendCreated } = require('../../utils/apiResponse');
const { NotFoundError } = require('../../utils/appError');
const { MODULE_CODES } = require('../../config/constants');

const getPermissionsCatalog = asyncHandler(async (_req, res) => {
  const permissions = await rbacRepo.getAllPermissions();
  return sendSuccess(res, { data: permissions });
});

const listRoles = asyncHandler(async (req, res) => {
  const roles = await rbacRepo.listRolesForCollege(req.tenant.collegeId, true);
  return sendSuccess(res, { data: roles });
});

const createRole = asyncHandler(async (req, res) => {
  const role = await rbacRepo.createRole(req.tenant.collegeId, req.body, req.user.userId);
  await auditRepo.logActivity({
    collegeId: req.tenant.collegeId,
    userId: req.user.userId,
    moduleCode: MODULE_CODES.RBAC,
    actionType: 'CREATE_ROLE',
    entityType: 'Roles',
    entityId: role.RoleId,
    newValues: req.body,
  });
  return sendCreated(res, role, 'Role created successfully');
});

const updateRole = asyncHandler(async (req, res) => {
  const roleId = parseInt(req.params.roleId, 10);
  const role = await rbacRepo.updateRole(req.tenant.collegeId, roleId, req.body);
  if (!role) throw new NotFoundError('Custom role not found or cannot edit system role');
  return sendSuccess(res, { data: role, message: 'Role updated successfully' });
});

const deleteRole = asyncHandler(async (req, res) => {
  const roleId = parseInt(req.params.roleId, 10);
  const ok = await rbacRepo.softDeleteRole(req.tenant.collegeId, roleId);
  if (!ok) throw new NotFoundError('Custom role not found or cannot delete system role');
  return sendSuccess(res, { message: 'Role deleted successfully' });
});

const getRolePermissions = asyncHandler(async (req, res) => {
  const roleId = parseInt(req.params.roleId, 10);
  await rbacRepo.assertRoleAccess(req.tenant.isSuperAdmin ? null : req.tenant.collegeId, roleId);
  const perms = await rbacRepo.getRolePermissionsForIds([roleId]);
  return sendSuccess(res, { data: perms });
});

const updateRolePermissions = asyncHandler(async (req, res) => {
  const roleId = parseInt(req.params.roleId, 10);
  await rbacRepo.assertRoleAccess(req.tenant.isSuperAdmin ? null : req.tenant.collegeId, roleId, { requireEditable: true });
  const items = req.body.permissions || [];
  await withTransaction(async (txReq) => {
    await rbacRepo.saveRolePermissions(roleId, items, txReq);
    await rbacRepo.insertPermissionHistory(
      {
        collegeId: req.tenant.collegeId,
        targetType: 'ROLE',
        targetId: roleId,
        permissionKey: 'BULK_UPDATE',
        newValue: `${items.length} permissions configured`,
        changedBy: req.user.userId,
        remarks: req.body.remarks || null,
      },
      txReq
    );
  });
  return sendSuccess(res, { message: 'Role permissions updated' });
});

const getUserOverrides = asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  await rbacRepo.assertUserInCollege(req.tenant.isSuperAdmin ? null : req.tenant.collegeId, userId);
  const overrides = await rbacRepo.getUserPermissionOverrides(userId);
  return sendSuccess(res, { data: overrides });
});

const updateUserOverrides = asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const targetUser = await rbacRepo.assertUserInCollege(req.tenant.isSuperAdmin ? null : req.tenant.collegeId, userId);
  const targetCollegeId = req.tenant.isSuperAdmin ? (targetUser?.CollegeId ?? null) : req.tenant.collegeId;
  const overrides = req.body.overrides || [];
  await withTransaction(async (txReq) => {
    await rbacRepo.saveUserPermissions(targetCollegeId, userId, overrides, req.user.userId, txReq);
    await rbacRepo.insertPermissionHistory(
      {
        collegeId: targetCollegeId,
        targetType: 'USER',
        targetId: userId,
        permissionKey: 'USER_OVERRIDES',
        newValue: `${overrides.length} overrides applied`,
        changedBy: req.user.userId,
        remarks: req.body.remarks || null,
      },
      txReq
    );
  });
  return sendSuccess(res, { message: 'User permission overrides updated' });
});

const getPermissionHistory = asyncHandler(async (req, res) => {
  const rows = await rbacRepo.listPermissionHistory(req.tenant.collegeId);
  return sendSuccess(res, { data: rows });
});

module.exports = {
  getPermissionsCatalog,
  listRoles,
  createRole,
  updateRole,
  deleteRole,
  getRolePermissions,
  updateRolePermissions,
  getUserOverrides,
  updateUserOverrides,
  getPermissionHistory,
};
