const rbacRepo = require('../repositories/rbac.repository');
const { USER_TYPES, DATA_SCOPES } = require('../config/constants');

function safeParseJson(str) {
  if (!str) return null;
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

/**
 * Resolve effective modules, permissions (with role inheritance + user overrides),
 * field restrictions, and data scope for an authenticated user.
 */
async function resolveUserAccessContext(userContext) {
  const modules = await rbacRepo.getEnabledModulesForCollege(userContext.CollegeId);
  const enabledModuleCodes = new Set(
    modules.filter((m) => Boolean(m.IsEnabled)).map((m) => m.ModuleCode)
  );

  // Super Admin has full global access
  if (userContext.UserType === USER_TYPES.SUPER_ADMIN) {
    const allPerms = await rbacRepo.getAllPermissions();
    const permissions = {};
    for (const p of allPerms) {
      permissions[p.PermissionKey] = {
        allowed: true,
        fieldRestrictions: null,
        dataScopeOverride: DATA_SCOPES.GLOBAL,
      };
    }
    return {
      modules,
      enabledModuleCodes: Array.from(enabledModuleCodes),
      permissions,
      dataScope: DATA_SCOPES.GLOBAL,
      assignedClasses: [],
    };
  }

  // Walk role inheritance chain (Parent first -> Child last)
  const roleChain = await rbacRepo.getRoleHierarchy(userContext.RoleId);
  const roleIds = roleChain.map((r) => r.RoleId);
  const rolePerms = await rbacRepo.getRolePermissionsForIds(roleIds);

  const permissions = {};
  const permsByRoleId = new Map();
  for (const rp of rolePerms) {
    if (!permsByRoleId.has(rp.RoleId)) permsByRoleId.set(rp.RoleId, []);
    permsByRoleId.get(rp.RoleId).push(rp);
  }

  for (const roleNode of roleChain) {
    const entries = permsByRoleId.get(roleNode.RoleId) || [];
    for (const entry of entries) {
      if (!enabledModuleCodes.has(entry.ModuleCode)) continue;
      permissions[entry.PermissionKey] = {
        allowed: Boolean(entry.IsAllowed),
        fieldRestrictions: safeParseJson(entry.FieldRestrictionsJson),
        dataScopeOverride: entry.DataScopeOverride || null,
      };
    }
  }

  // Apply individual user permission overrides (ALLOW / DENY)
  const userOverrides = await rbacRepo.getUserPermissionOverrides(userContext.UserId);
  for (const ov of userOverrides) {
    if (!enabledModuleCodes.has(ov.ModuleCode)) continue;
    if (ov.Effect === 'DENY') {
      permissions[ov.PermissionKey] = {
        allowed: false,
        fieldRestrictions: safeParseJson(ov.FieldRestrictionsJson),
        dataScopeOverride: ov.DataScopeOverride || null,
      };
    } else if (ov.Effect === 'ALLOW') {
      permissions[ov.PermissionKey] = {
        allowed: true,
        fieldRestrictions: safeParseJson(ov.FieldRestrictionsJson),
        dataScopeOverride: ov.DataScopeOverride || null,
      };
    }
  }

  const assignedClasses = userContext.StaffId
    ? await rbacRepo.getStaffAssignedClasses(userContext.CollegeId, userContext.StaffId)
    : [];

  return {
    modules,
    enabledModuleCodes: Array.from(enabledModuleCodes),
    permissions,
    dataScope: userContext.DataScope || DATA_SCOPES.COLLEGE,
    assignedClasses,
  };
}

module.exports = { resolveUserAccessContext };
