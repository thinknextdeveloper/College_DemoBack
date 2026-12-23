const { sql, executeQuery } = require('../database/queryExecutor');
const MENU_SQL = require('../sql/menu.sql');

async function listEffectiveMenus(panelKey, collegeId) {
  const res = await executeQuery(MENU_SQL.LIST_EFFECTIVE_MENUS, [
    { name: 'PanelKey', type: sql.NVarChar(40), value: panelKey },
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
  ]);
  return res.recordset;
}

async function listManageMenus({ panelKey = null, collegeId = null, isSuperAdmin = false }) {
  const res = await executeQuery(MENU_SQL.LIST_MANAGE_MENUS, [
    { name: 'PanelKey', type: sql.NVarChar(40), value: panelKey || null },
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    { name: 'IsSuperAdmin', type: sql.Bit, value: isSuperAdmin ? 1 : 0 },
  ]);
  return res.recordset;
}

async function findMenuById(menuId) {
  const res = await executeQuery(MENU_SQL.FIND_MENU_BY_ID, [
    { name: 'MenuId', type: sql.Int, value: menuId },
  ]);
  return res.recordset[0] || null;
}

async function findModuleByCode(moduleCode) {
  if (!moduleCode) return null;
  const res = await executeQuery(MENU_SQL.FIND_MODULE_BY_CODE, [
    { name: 'ModuleCode', type: sql.NVarChar(50), value: moduleCode },
  ]);
  return res.recordset[0] || null;
}

async function createMenu(data) {
  const res = await executeQuery(MENU_SQL.CREATE_MENU, [
    { name: 'ParentMenuId', type: sql.Int, value: data.parentMenuId || null },
    { name: 'ModuleId', type: sql.Int, value: data.moduleId || null },
    { name: 'ModuleCode', type: sql.NVarChar(50), value: data.moduleCode || null },
    { name: 'PanelKey', type: sql.NVarChar(40), value: data.panelKey },
    { name: 'MenuName', type: sql.NVarChar(100), value: data.menuName },
    { name: 'MenuLabel', type: sql.NVarChar(150), value: data.menuLabel },
    { name: 'RoutePath', type: sql.NVarChar(200), value: data.routePath },
    { name: 'Icon', type: sql.NVarChar(60), value: data.icon || 'Circle' },
    { name: 'DisplayOrder', type: sql.Int, value: data.displayOrder ?? 0 },
    { name: 'IsVisible', type: sql.Bit, value: data.isVisible !== false ? 1 : 0 },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
    { name: 'RequiredPermission', type: sql.NVarChar(100), value: data.requiredPermission || null },
    { name: 'CollegeId', type: sql.Int, value: data.collegeId || null },
  ]);
  return res.recordset[0];
}

async function updateMenu(menuId, data) {
  const res = await executeQuery(MENU_SQL.UPDATE_MENU, [
    { name: 'MenuId', type: sql.Int, value: menuId },
    { name: 'ParentMenuId', type: sql.Int, value: data.parentMenuId || null },
    { name: 'ModuleId', type: sql.Int, value: data.moduleId || null },
    { name: 'ModuleCode', type: sql.NVarChar(50), value: data.moduleCode || null },
    { name: 'MenuLabel', type: sql.NVarChar(150), value: data.menuLabel },
    { name: 'RoutePath', type: sql.NVarChar(200), value: data.routePath },
    { name: 'Icon', type: sql.NVarChar(60), value: data.icon || 'Circle' },
    { name: 'DisplayOrder', type: sql.Int, value: data.displayOrder ?? 0 },
    { name: 'IsVisible', type: sql.Bit, value: data.isVisible !== false ? 1 : 0 },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
    { name: 'RequiredPermission', type: sql.NVarChar(100), value: data.requiredPermission || null },
  ]);
  return res.recordset[0] || null;
}

async function updateMenuOrder(item, { isSuperAdmin, collegeId }, txReq = null) {
  const hasParent = Object.prototype.hasOwnProperty.call(item, 'parentMenuId');
  await executeQuery(
    MENU_SQL.UPDATE_MENU_ORDER,
    [
      { name: 'MenuId', type: sql.Int, value: Number(item.menuId) },
      { name: 'DisplayOrder', type: sql.Int, value: Number(item.displayOrder) },
      { name: 'HasParent', type: sql.Bit, value: hasParent ? 1 : 0 },
      { name: 'ParentMenuId', type: sql.Int, value: hasParent ? (item.parentMenuId || null) : null },
      { name: 'IsSuperAdmin', type: sql.Bit, value: isSuperAdmin ? 1 : 0 },
      { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    ],
    txReq
  );
}

async function disableMenu(menuId) {
  await executeQuery(MENU_SQL.SOFT_DISABLE_MENU, [
    { name: 'MenuId', type: sql.Int, value: menuId },
  ]);
}

module.exports = {
  listEffectiveMenus,
  listManageMenus,
  findMenuById,
  findModuleByCode,
  createMenu,
  updateMenu,
  updateMenuOrder,
  disableMenu,
};
