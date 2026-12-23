const menuRepo = require('../repositories/menu.repository');
const auditRepo = require('../repositories/audit.repository');
const { withTransaction } = require('../database/transaction');
const { USER_TYPES, MODULE_CODES } = require('../config/constants');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../utils/appError');

const VALID_PANELS = new Set(['SUPER_ADMIN', 'COLLEGE_ADMIN', 'STAFF', 'STUDENT']);

function resolvePanelKeyForUser(userType) {
  if (userType === USER_TYPES.SUPER_ADMIN) return 'SUPER_ADMIN';
  if (userType === USER_TYPES.STUDENT) return 'STUDENT';
  if (userType === USER_TYPES.STAFF) return 'STAFF';
  return 'COLLEGE_ADMIN';
}

function buildMenuTree(flatRows) {
  const byId = new Map();
  const roots = [];

  for (const row of flatRows) {
    byId.set(row.MenuId, {
      menuId: row.MenuId,
      parentMenuId: row.ParentMenuId || null,
      moduleId: row.ModuleId || null,
      moduleCode: row.ModuleCode || null,
      panelKey: row.PanelKey,
      name: row.MenuName,
      label: row.MenuLabel,
      path: row.RoutePath,
      icon: row.Icon || 'Circle',
      displayOrder: row.DisplayOrder,
      permission: row.RequiredPermission || null,
      children: [],
    });
  }

  for (const node of byId.values()) {
    if (node.parentMenuId && byId.has(node.parentMenuId)) {
      byId.get(node.parentMenuId).children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

function filterMenusForAccess(rows, { userType, enabledModuleCodes, permissions }) {
  const isSuperAdmin = userType === USER_TYPES.SUPER_ADMIN;
  const enabledSet = new Set(enabledModuleCodes || []);

  // If a college overrides a global menu by MenuName, college-specific row wins
  const dedupByName = new Map();
  for (const row of rows) {
    const existing = dedupByName.get(row.MenuName);
    if (!existing || (row.CollegeId !== null && existing.CollegeId === null)) {
      dedupByName.set(row.MenuName, row);
    }
  }

  const candidates = Array.from(dedupByName.values()).sort(
    (a, b) => a.DisplayOrder - b.DisplayOrder || a.MenuId - b.MenuId
  );

  const allowed = candidates.filter((item) => {
    if (isSuperAdmin) return true;
    if (item.ModuleCode && !enabledSet.has(item.ModuleCode)) return false;
    if (item.RequiredPermission && permissions?.[item.RequiredPermission]?.allowed !== true) {
      return false;
    }
    return true;
  });

  return buildMenuTree(allowed);
}

function getFirstRoutePath(menuTree, fallback = '/login') {
  for (const item of menuTree) {
    if (item.path) return item.path;
    if (item.children?.length) {
      const childPath = getFirstRoutePath(item.children, null);
      if (childPath) return childPath;
    }
  }
  return fallback;
}

async function resolveMenusForUser(userContext, accessContext) {
  const panelKey = resolvePanelKeyForUser(userContext.UserType);
  const rawMenus = await menuRepo.listEffectiveMenus(panelKey, userContext.CollegeId);
  const tree = filterMenusForAccess(rawMenus, {
    userType: userContext.UserType,
    enabledModuleCodes: accessContext.enabledModuleCodes,
    permissions: accessContext.permissions,
  });
  const homeRoute = getFirstRoutePath(
    tree,
    panelKey === 'SUPER_ADMIN'
      ? '/super-admin/dashboard'
      : panelKey === 'STUDENT'
        ? '/student/dashboard'
        : panelKey === 'STAFF'
          ? '/staff/dashboard'
          : '/college-admin/dashboard'
  );
  return { panelKey, menus: tree, homeRoute };
}

async function listManageMenus(reqUser, { panelKey, collegeId }) {
  const isSuperAdmin = reqUser.isSuperAdmin;
  if (!isSuperAdmin && panelKey === 'SUPER_ADMIN') {
    throw new ForbiddenError('Only Super Admin can manage Super Admin menus');
  }
  const scopedCollegeId = isSuperAdmin
    ? (collegeId ? Number(collegeId) : null)
    : reqUser.collegeId;
  return menuRepo.listManageMenus({
    panelKey: panelKey || null,
    collegeId: scopedCollegeId,
    isSuperAdmin,
  });
}

async function createMenu(payload, reqUser) {
  const isSuperAdmin = reqUser.isSuperAdmin;
  const panelKey = String(payload.panelKey || '').toUpperCase();
  if (!VALID_PANELS.has(panelKey)) {
    throw new BadRequestError(`Invalid panelKey. Allowed: ${Array.from(VALID_PANELS).join(', ')}`);
  }
  if (!isSuperAdmin && panelKey === 'SUPER_ADMIN') {
    throw new ForbiddenError('Only Super Admin can create Super Admin menus');
  }
  if (!payload.menuName?.trim() || !payload.menuLabel?.trim() || !payload.routePath?.trim()) {
    throw new BadRequestError('menuName, menuLabel, and routePath are required');
  }

  const moduleRec = payload.moduleCode ? await menuRepo.findModuleByCode(String(payload.moduleCode).toUpperCase()) : null;
  const collegeId = isSuperAdmin
    ? (payload.collegeId ? Number(payload.collegeId) : null)
    : reqUser.collegeId;

  const created = await menuRepo.createMenu({
    parentMenuId: payload.parentMenuId ? Number(payload.parentMenuId) : null,
    moduleId: moduleRec?.ModuleId || null,
    moduleCode: moduleRec?.ModuleCode || (payload.moduleCode ? String(payload.moduleCode).toUpperCase() : null),
    panelKey,
    menuName: String(payload.menuName).trim(),
    menuLabel: String(payload.menuLabel).trim(),
    routePath: String(payload.routePath).trim(),
    icon: payload.icon ? String(payload.icon).trim() : 'Circle',
    displayOrder: Number.isFinite(Number(payload.displayOrder)) ? Number(payload.displayOrder) : 0,
    isVisible: payload.isVisible !== false,
    isActive: payload.isActive !== false,
    requiredPermission: payload.requiredPermission ? String(payload.requiredPermission).trim() : null,
    collegeId,
  });

  await auditRepo.logActivity({
    collegeId,
    userId: reqUser.userId,
    moduleCode: MODULE_CODES.SETTINGS,
    actionType: 'CREATE_MENU',
    entityType: 'Menus',
    entityId: created.MenuId,
    newValues: payload,
  }).catch(() => {});

  return created;
}

async function updateMenu(menuId, payload, reqUser) {
  const existing = await menuRepo.findMenuById(menuId);
  if (!existing) throw new NotFoundError('Menu item not found');
  if (!reqUser.isSuperAdmin && existing.CollegeId !== reqUser.collegeId) {
    throw new ForbiddenError('Cannot modify global or another college menu item');
  }
  const moduleRec = payload.moduleCode ? await menuRepo.findModuleByCode(String(payload.moduleCode).toUpperCase()) : null;

  const updated = await menuRepo.updateMenu(menuId, {
    parentMenuId: payload.parentMenuId !== undefined ? (payload.parentMenuId ? Number(payload.parentMenuId) : null) : existing.ParentMenuId,
    moduleId: moduleRec ? moduleRec.ModuleId : (payload.moduleCode === null ? null : existing.ModuleId),
    moduleCode: payload.moduleCode !== undefined ? (payload.moduleCode ? String(payload.moduleCode).toUpperCase() : null) : existing.ModuleCode,
    menuLabel: payload.menuLabel !== undefined ? String(payload.menuLabel).trim() : existing.MenuLabel,
    routePath: payload.routePath !== undefined ? String(payload.routePath).trim() : existing.RoutePath,
    icon: payload.icon !== undefined ? String(payload.icon).trim() : existing.Icon,
    displayOrder: payload.displayOrder !== undefined ? Number(payload.displayOrder) : existing.DisplayOrder,
    isVisible: payload.isVisible !== undefined ? Boolean(payload.isVisible) : Boolean(existing.IsVisible),
    isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : Boolean(existing.IsActive),
    requiredPermission: payload.requiredPermission !== undefined ? (payload.requiredPermission ? String(payload.requiredPermission).trim() : null) : existing.RequiredPermission,
  });

  await auditRepo.logActivity({
    collegeId: existing.CollegeId,
    userId: reqUser.userId,
    moduleCode: MODULE_CODES.SETTINGS,
    actionType: 'UPDATE_MENU',
    entityType: 'Menus',
    entityId: menuId,
    oldValues: existing,
    newValues: payload,
  }).catch(() => {});

  return updated;
}

async function reorderMenus(items, reqUser) {
  if (!Array.isArray(items) || !items.length) {
    throw new BadRequestError('items array is required for reordering');
  }
  await withTransaction(async (txReq) => {
    for (const item of items) {
      if (!item.menuId || !Number.isFinite(Number(item.displayOrder))) {
        throw new BadRequestError('Each reorder entry requires menuId and displayOrder');
      }
      await menuRepo.updateMenuOrder(
        item,
        { isSuperAdmin: reqUser.isSuperAdmin, collegeId: reqUser.collegeId },
        txReq
      );
    }
  });

  await auditRepo.logActivity({
    collegeId: reqUser.isSuperAdmin ? null : reqUser.collegeId,
    userId: reqUser.userId,
    moduleCode: MODULE_CODES.SETTINGS,
    actionType: 'REORDER_MENUS',
    entityType: 'Menus',
    newValues: { count: items.length, items },
  }).catch(() => {});

  return { updatedCount: items.length };
}

async function deleteMenu(menuId, reqUser) {
  const existing = await menuRepo.findMenuById(menuId);
  if (!existing) throw new NotFoundError('Menu item not found');
  if (!reqUser.isSuperAdmin && existing.CollegeId !== reqUser.collegeId) {
    throw new ForbiddenError('Cannot delete global or another college menu item');
  }
  await menuRepo.disableMenu(menuId);
  await auditRepo.logActivity({
    collegeId: existing.CollegeId,
    userId: reqUser.userId,
    moduleCode: MODULE_CODES.SETTINGS,
    actionType: 'DISABLE_MENU',
    entityType: 'Menus',
    entityId: menuId,
  }).catch(() => {});
}

module.exports = {
  resolvePanelKeyForUser,
  resolveMenusForUser,
  listManageMenus,
  createMenu,
  updateMenu,
  reorderMenus,
  deleteMenu,
};
