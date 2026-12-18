const express = require('express');
const ctrl = require('../../controllers/collegeAdmin/examination.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { requireModule } = require('../../middleware/moduleGate.middleware');
const { requirePermission } = require('../../middleware/permission.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { createExamSchema } = require('../../validators/erpModules.validator');
const { MODULE_CODES } = require('../../config/constants');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation, requireModule(MODULE_CODES.EXAMINATION));

router.get('/', requirePermission('EXAMINATION.VIEW'), ctrl.listExams);
router.post('/', requirePermission('EXAMINATION.ADD'), validate(createExamSchema), ctrl.createExam);
router.post('/:id/marks', requirePermission(['EXAMINATION.ADD', 'EXAMINATION.EDIT']), ctrl.saveMarks);
router.patch('/:id/publish', requirePermission('EXAMINATION.APPROVE'), ctrl.publishExam);
router.get('/marks/list', requirePermission('EXAMINATION.VIEW'), ctrl.listMarks);
router.get('/marksheet/:studentId/pdf', requirePermission('EXAMINATION.PRINT'), ctrl.downloadMarksheetPdf);
router.get('/revaluations', requirePermission('EXAMINATION.VIEW'), ctrl.listRevaluations);

module.exports = router;
