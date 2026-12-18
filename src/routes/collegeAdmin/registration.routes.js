const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/registration.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission } = require('../../middleware/permission.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { createRegistrationSchema } = require('../../validators/erpModules.validator');
const { MODULE_CODES } = require('../../config/constants');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation, requireModule(MODULE_CODES.REGISTRATION));

router.get('/', requirePermission('REGISTRATION.VIEW'), ctrl.listRegistrations);
router.get('/:id', requirePermission('REGISTRATION.VIEW'), ctrl.getRegistration);
router.post('/', requirePermission('REGISTRATION.ADD'), validate(createRegistrationSchema), ctrl.createRegistration);
router.patch('/:id/decision', requirePermission(['REGISTRATION.APPROVE', 'REGISTRATION.REJECT']), ctrl.approveOrReject);
router.delete('/:id', requirePermission('REGISTRATION.DELETE'), ctrl.deleteRegistration);

module.exports = router;
