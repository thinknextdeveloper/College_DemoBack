const express = require('express');
const ctrl = require('../../controllers/shared/shared.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation);

// Global search scoped strictly to req.tenant.collegeId
router.get('/search', ctrl.search);
router.get('/notifications', ctrl.listNotifications);
router.patch('/notifications/:id/read', ctrl.markNotificationRead);

module.exports = router;
