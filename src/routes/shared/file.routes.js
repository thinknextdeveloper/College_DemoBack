const express = require('express');
const fileController = require('../../controllers/shared/file.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { upload } = require('../../middleware/upload.middleware');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation);

router.post('/upload', upload.single('file'), fileController.uploadFile);
router.get('/:fileId', fileController.downloadFile);

module.exports = router;
