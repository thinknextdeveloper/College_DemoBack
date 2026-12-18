const express = require('express');
const multer = require('multer');
const ctrl = require('../../controllers/collegeAdmin/staff.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission } = require('../../middleware/permission.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { createStaffSchema, updateStaffSchema, resetStaffPasswordSchema } = require('../../validators/erpModules.validator');
const { MODULE_CODES } = require('../../config/constants');

const memoryUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation, requireModule(MODULE_CODES.STAFF));

router.get('/', requirePermission('STAFF.VIEW'), ctrl.listStaff);
router.get('/:id', requirePermission('STAFF.VIEW'), ctrl.getStaff);
router.post('/', requirePermission('STAFF.ADD'), validate(createStaffSchema), ctrl.createStaff);
router.post('/bulk-import', requirePermission('STAFF.ADD'), memoryUpload.single('file'), ctrl.bulkImportStaff);
router.put('/:id', requirePermission('STAFF.EDIT'), validate(updateStaffSchema), ctrl.updateStaff);
router.post('/:id/reset-password', requirePermission('STAFF.EDIT'), validate(resetStaffPasswordSchema), ctrl.resetStaffPassword);
router.delete('/:id', requirePermission('STAFF.DELETE'), ctrl.deleteStaff);

module.exports = router;
