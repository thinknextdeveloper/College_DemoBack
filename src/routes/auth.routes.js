const express = require('express');
const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { loginLimiter } = require('../middleware/rateLimit.middleware');
const { loginSchema, refreshSchema, changePasswordSchema } = require('../validators/auth.validator');

const router = express.Router();

router.get('/login-types', authController.getLoginTypes);
router.get('/config', authController.getPublicConfig);
router.post('/login', loginLimiter, validate(loginSchema), authController.login);
router.post('/refresh', validate(refreshSchema), authController.refresh);
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.me);
router.post('/change-password', authenticate, validate(changePasswordSchema), authController.changePassword);

module.exports = router;
