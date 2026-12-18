const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/enquiry.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission } = require('../../middleware/permission.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { createEnquirySchema } = require('../../validators/erpModules.validator');
const { MODULE_CODES } = require('../../config/constants');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation, requireModule(MODULE_CODES.ENQUIRY));

router.get('/', requirePermission('ENQUIRY.VIEW'), ctrl.listEnquiries);
router.get('/:id', requirePermission('ENQUIRY.VIEW'), ctrl.getEnquiry);
router.post('/', requirePermission('ENQUIRY.ADD'), validate(createEnquirySchema), ctrl.createEnquiry);
router.put('/:id', requirePermission('ENQUIRY.EDIT'), ctrl.updateEnquiry);
router.delete('/:id', requirePermission('ENQUIRY.DELETE'), ctrl.deleteEnquiry);
router.post('/:id/followups', requirePermission('ENQUIRY.EDIT'), ctrl.addFollowup);

module.exports = router;
