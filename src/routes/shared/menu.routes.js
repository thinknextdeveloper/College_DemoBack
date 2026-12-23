const express = require('express');
const ctrl = require('../../controllers/shared/menu.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { requirePermission } = require('../../middleware/permission.middleware');

const router = express.Router();
router.use(authenticate);

// Authenticated user's own dynamic menu tree (filtered server-side by role, permissions & enabled modules)
router.get('/my', ctrl.getMyMenus);

// Dynamic menu administration (Super Admin global, or College Admin with SETTINGS permission for own college)
router.get('/manage', requirePermission(['SETTINGS.VIEW', 'RBAC.VIEW']), ctrl.listManageMenus);
router.post('/', requirePermission('SETTINGS.EDIT'), ctrl.createMenu);
router.patch('/reorder', requirePermission('SETTINGS.EDIT'), ctrl.reorderMenus);
router.put('/:menuId', requirePermission('SETTINGS.EDIT'), ctrl.updateMenu);
router.delete('/:menuId', requirePermission('SETTINGS.DELETE'), ctrl.deleteMenu);

module.exports = router;
