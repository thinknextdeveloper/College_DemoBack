const express = require('express');
const ctrl = require('../../controllers/shared/metadata.controller');
const { authenticate } = require('../../middleware/auth.middleware');

const router = express.Router();
router.use(authenticate);

router.get('/academic-config', ctrl.getAcademicConfig);
router.get('/reports', ctrl.getReports);
router.get('/lookups', ctrl.getLookups);
router.get('/dashboard-widgets', ctrl.getDashboardWidgets);

module.exports = router;
