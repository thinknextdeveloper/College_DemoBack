const asyncHandler = require('../../utils/asyncHandler');
const menuService = require('../../services/menu.service');
const authRepo = require('../../repositories/auth.repository');
const { sendSuccess, sendCreated } = require('../../utils/apiResponse');

const getMyMenus = asyncHandler(async (req, res) => {
  const userContext = await authRepo.findUserContextById(req.user.userId);
  const accessContext = {
    enabledModuleCodes: req.user.enabledModuleCodes || [],
    permissions: req.user.permissions || {},
  };
  const data = await menuService.resolveMenusForUser(userContext, accessContext);
  return sendSuccess(res, { data });
});

const listManageMenus = asyncHandler(async (req, res) => {
  const rows = await menuService.listManageMenus(req.user, {
    panelKey: req.query.panelKey || null,
    collegeId: req.query.collegeId || null,
  });
  return sendSuccess(res, { data: rows });
});

const createMenu = asyncHandler(async (req, res) => {
  const created = await menuService.createMenu(req.body, req.user);
  return sendCreated(res, created, 'Menu item created');
});

const updateMenu = asyncHandler(async (req, res) => {
  const updated = await menuService.updateMenu(parseInt(req.params.menuId, 10), req.body, req.user);
  return sendSuccess(res, { data: updated, message: 'Menu item updated' });
});

const reorderMenus = asyncHandler(async (req, res) => {
  const result = await menuService.reorderMenus(req.body.items, req.user);
  return sendSuccess(res, { data: result, message: 'Menu order updated' });
});

const deleteMenu = asyncHandler(async (req, res) => {
  await menuService.deleteMenu(parseInt(req.params.menuId, 10), req.user);
  return sendSuccess(res, { message: 'Menu item disabled' });
});

module.exports = {
  getMyMenus,
  listManageMenus,
  createMenu,
  updateMenu,
  reorderMenus,
  deleteMenu,
};
