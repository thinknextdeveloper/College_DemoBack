const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const { BadRequestError } = require('../utils/appError');

const uploadRoot = path.resolve(__dirname, '../../', env.UPLOAD_DIR);
const allowedMimeTypes = new Set(
  env.ALLOWED_MIME_TYPES.split(',').map((m) => m.trim()).filter(Boolean)
);

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const collegeFolder = req.tenant?.collegeId ? `college_${req.tenant.collegeId}` : 'global';
    const entityFolder = (req.body?.entityType || req.query?.entityType || 'general')
      .replace(/[^a-zA-Z0-9_-]/g, '_');
    const targetDir = path.join(uploadRoot, collegeFolder, entityFolder);
    fs.mkdirSync(targetDir, { recursive: true });
    cb(null, targetDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});

function fileFilter(_req, file, cb) {
  if (!allowedMimeTypes.has(file.mimetype)) {
    return cb(new BadRequestError(`Unsupported file type: ${file.mimetype}`));
  }
  return cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024,
  },
});

module.exports = { upload, uploadRoot };
