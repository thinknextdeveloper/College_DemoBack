const express = require('express');
const ctrl = require('../../controllers/shared/health.controller');

const router = express.Router();

router.get('/', ctrl.getHealth);

module.exports = router;
