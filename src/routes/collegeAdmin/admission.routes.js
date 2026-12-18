const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/admission.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission } = require('../../middleware/permission.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { createAdmissionSchema } = require('../../validators/erpModules.validator');
const { MODULE_CODES } = require('../../config/constants');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation, requireModule(MODULE_CODES.ADMISSION));

router.get('/', requirePermission('ADMISSION.VIEW'), ctrl.listAdmissions);
router.get('/:id', requirePermission('ADMISSION.VIEW'), ctrl.getAdmission);
router.post('/', requirePermission('ADMISSION.ADD'), validate(createAdmissionSchema), ctrl.createAdmission);
router.patch('/:id/verify', requirePermission('ADMISSION.EDIT'), ctrl.verifyDocuments);
router.patch('/:id/decision', requirePermission(['ADMISSION.APPROVE', 'ADMISSION.REJECT']), ctrl.decideAdmission);
router.get('/:id/letter-pdf', requirePermission('ADMISSION.PRINT'), ctrl.downloadAdmissionLetter);
router.get('/:id/id-card-pdf', requirePermission('ADMISSION.PRINT'), ctrl.downloadIdCard);
router.delete('/:id', requirePermission('ADMISSION.DELETE'), ctrl.deleteAdmission);

module.exports = router;
