const { sql, executeQuery } = require('../database/queryExecutor');
const RBAC_SQL = require('../sql/rbac.sql');
const { ForbiddenError, NotFoundError } = require('../utils/appError');

async function assertRoleAccess(collegeId, roleId, { requireEditable = false } = {}) {
  const res = await executeQuery(
    `SELECT TOP 1 RoleId, CollegeId, IsSystemRole
     FROM dbo.Roles
     WHERE RoleId = @RoleId AND IsDeleted = 0`,
    [{ name: 'RoleId', type: sql.Int, value: roleId }]
  );
  const role = res.recordset[0];
  if (!role) throw new NotFoundError('Role not found');

  if (collegeId !== null) {
    if (role.CollegeId !== null && role.CollegeId !== collegeId) {
      throw new ForbiddenError('Cannot access roles of another college');
    }
    if (requireEditable && (role.CollegeId !== collegeId || role.IsSystemRole)) {
      throw new ForbiddenError('Cannot modify global or system roles');
    }
  }
  return role;
}

async function assertUserInCollege(collegeId, userId) {
  const res = await executeQuery(
    `SELECT TOP 1 UserId, CollegeId
     FROM dbo.Users
     WHERE UserId = @UserId AND IsDeleted = 0`,
    [{ name: 'UserId', type: sql.Int, value: userId }]
  );
  const user = res.recordset[0];
  if (!user) throw new NotFoundError('User not found');
  if (collegeId !== null && user.CollegeId !== collegeId) {
    throw new ForbiddenError('Cannot access or modify users of another college');
  }
  return user;
}

async function getEnabledModulesForCollege(collegeId) {
  if (!collegeId) {
    const res = await executeQuery(RBAC_SQL.GET_ALL_MODULES);
    return res.recordset.map((m) => ({ ...m, IsEnabled: true }));
  }
  const res = await executeQuery(RBAC_SQL.GET_ENABLED_MODULES_FOR_COLLEGE, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.recordset;
}

async function getAllPermissions() {
  const res = await executeQuery(RBAC_SQL.GET_ALL_PERMISSIONS);
  return res.recordset;
}

async function getRoleHierarchy(roleId) {
  if (!roleId) return [];
  const res = await executeQuery(RBAC_SQL.GET_ROLE_WITH_CHAIN, [
    { name: 'RoleId', type: sql.Int, value: roleId },
  ]);
  return res.recordset;
}

async function getRolePermissionsForIds(roleIds) {
  if (!roleIds.length) return [];
  const res = await executeQuery(RBAC_SQL.GET_ROLE_PERMISSIONS_FOR_ROLE_IDS, [
    { name: 'RoleIdsCsv', type: sql.NVarChar(500), value: roleIds.join(',') },
  ]);
  return res.recordset;
}

async function getUserPermissionOverrides(userId) {
  const res = await executeQuery(RBAC_SQL.GET_USER_PERMISSION_OVERRIDES, [
    { name: 'UserId', type: sql.Int, value: userId },
  ]);
  return res.recordset;
}

async function getStaffAssignedClasses(collegeId, staffId) {
  if (!collegeId || !staffId) return [];
  const res = await executeQuery(RBAC_SQL.GET_STAFF_ASSIGNED_CLASSES, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'StaffId', type: sql.Int, value: staffId },
  ]);
  return res.recordset;
}

async function listRolesForCollege(collegeId, includeGlobal = true) {
  const res = await executeQuery(RBAC_SQL.LIST_ROLES_FOR_COLLEGE, [
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    { name: 'IncludeGlobal', type: sql.Bit, value: includeGlobal ? 1 : 0 },
  ]);
  return res.recordset;
}

async function createRole(collegeId, data, createdBy) {
  const res = await executeQuery(RBAC_SQL.CREATE_ROLE, [
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    { name: 'RoleCode', type: sql.NVarChar(60), value: data.roleCode },
    { name: 'RoleName', type: sql.NVarChar(100), value: data.roleName },
    { name: 'Description', type: sql.NVarChar(300), value: data.description || null },
    { name: 'DataScope', type: sql.NVarChar(30), value: data.dataScope || 'COLLEGE' },
    { name: 'ParentRoleId', type: sql.Int, value: data.parentRoleId || null },
    { name: 'CreatedBy', type: sql.Int, value: createdBy },
  ]);
  return res.recordset[0];
}

async function updateRole(collegeId, roleId, data) {
  const res = await executeQuery(RBAC_SQL.UPDATE_ROLE, [
    { name: 'RoleId', type: sql.Int, value: roleId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'RoleName', type: sql.NVarChar(100), value: data.roleName },
    { name: 'Description', type: sql.NVarChar(300), value: data.description || null },
    { name: 'DataScope', type: sql.NVarChar(30), value: data.dataScope || 'COLLEGE' },
    { name: 'ParentRoleId', type: sql.Int, value: data.parentRoleId || null },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function softDeleteRole(collegeId, roleId) {
  const res = await executeQuery(RBAC_SQL.SOFT_DELETE_ROLE, [
    { name: 'RoleId', type: sql.Int, value: roleId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.rowsAffected[0] > 0;
}

async function saveRolePermissions(roleId, permissionsList, txReq = null) {
  await executeQuery(RBAC_SQL.CLEAR_ROLE_PERMISSIONS, [{ name: 'RoleId', type: sql.Int, value: roleId }], txReq);
  for (const item of permissionsList) {
    await executeQuery(
      RBAC_SQL.UPSERT_ROLE_PERMISSION,
      [
        { name: 'RoleId', type: sql.Int, value: roleId },
        { name: 'PermissionId', type: sql.Int, value: item.permissionId },
        { name: 'IsAllowed', type: sql.Bit, value: item.isAllowed !== false ? 1 : 0 },
        { name: 'FieldRestrictionsJson', type: sql.NVarChar(sql.MAX), value: item.fieldRestrictions ? JSON.stringify(item.fieldRestrictions) : null },
        { name: 'DataScopeOverride', type: sql.NVarChar(30), value: item.dataScopeOverride || null },
      ],
      txReq
    );
  }
}

async function saveUserPermissions(collegeId, userId, overrides, updatedBy, txReq = null) {
  await executeQuery(
    RBAC_SQL.CLEAR_USER_PERMISSIONS,
    [
      { name: 'UserId', type: sql.Int, value: userId },
      { name: 'CollegeId', type: sql.Int, value: collegeId },
    ],
    txReq
  );

  for (const ov of overrides) {
    await executeQuery(
      RBAC_SQL.INSERT_USER_PERMISSION,
      [
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'UserId', type: sql.Int, value: userId },
        { name: 'PermissionId', type: sql.Int, value: ov.permissionId },
        { name: 'Effect', type: sql.NVarChar(10), value: ov.effect },
        { name: 'FieldRestrictionsJson', type: sql.NVarChar(sql.MAX), value: ov.fieldRestrictions ? JSON.stringify(ov.fieldRestrictions) : null },
        { name: 'DataScopeOverride', type: sql.NVarChar(30), value: ov.dataScopeOverride || null },
        { name: 'UpdatedBy', type: sql.Int, value: updatedBy },
      ],
      txReq
    );
  }
}

async function insertPermissionHistory(entry, txReq = null) {
  await executeQuery(
    RBAC_SQL.INSERT_PERMISSION_HISTORY,
    [
      { name: 'CollegeId', type: sql.Int, value: entry.collegeId || null },
      { name: 'TargetType', type: sql.NVarChar(20), value: entry.targetType },
      { name: 'TargetId', type: sql.Int, value: entry.targetId },
      { name: 'PermissionKey', type: sql.NVarChar(100), value: entry.permissionKey },
      { name: 'OldValue', type: sql.NVarChar(200), value: entry.oldValue || null },
      { name: 'NewValue', type: sql.NVarChar(200), value: entry.newValue || null },
      { name: 'ChangedBy', type: sql.Int, value: entry.changedBy },
      { name: 'Remarks', type: sql.NVarChar(300), value: entry.remarks || null },
    ],
    txReq
  );
}

async function listPermissionHistory(collegeId) {
  const res = await executeQuery(RBAC_SQL.LIST_PERMISSION_HISTORY, [
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
  ]);
  return res.recordset;
}

async function upsertModuleSetting(collegeId, moduleCode, isEnabled, configJson, updatedBy) {
  await executeQuery(RBAC_SQL.UPSERT_MODULE_SETTING, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ModuleCode', type: sql.NVarChar(50), value: moduleCode },
    { name: 'IsEnabled', type: sql.Bit, value: isEnabled ? 1 : 0 },
    { name: 'ConfigJson', type: sql.NVarChar(sql.MAX), value: configJson || null },
    { name: 'UpdatedBy', type: sql.Int, value: updatedBy },
  ]);
}

module.exports = {
  assertRoleAccess,
  assertUserInCollege,
  getEnabledModulesForCollege,
  getAllPermissions,
  getRoleHierarchy,
  getRolePermissionsForIds,
  getUserPermissionOverrides,
  getStaffAssignedClasses,
  listRolesForCollege,
  createRole,
  updateRole,
  softDeleteRole,
  saveRolePermissions,
  saveUserPermissions,
  insertPermissionHistory,
  listPermissionHistory,
  upsertModuleSetting,
};
