const path = require('path');
const fs = require('fs');
const asyncHandler = require('../../utils/asyncHandler');
const fileRepo = require('../../repositories/file.repository');
const { uploadRoot } = require('../../middleware/upload.middleware');
const { sendCreated } = require('../../utils/apiResponse');
const { BadRequestError, NotFoundError } = require('../../utils/appError');

const uploadFile = asyncHandler(async (req, res) => {
  if (!req.file) throw new BadRequestError('No file uploaded');
  const relativePath = path.relative(uploadRoot, req.file.path).replace(/\\/g, '/');
  const saved = await fileRepo.insertFile({
    collegeId: req.tenant.collegeId,
    entityType: req.body.entityType || 'general',
    entityId: req.body.entityId ? parseInt(req.body.entityId, 10) : null,
    originalName: req.file.originalname,
    storedName: req.file.filename,
    relativePath,
    mimeType: req.file.mimetype,
    sizeBytes: req.file.size,
    uploadedBy: req.user.userId,
  });
  return sendCreated(res, saved, 'File uploaded successfully');
});

const downloadFile = asyncHandler(async (req, res) => {
  const fileId = parseInt(req.params.fileId, 10);
  const record = await fileRepo.findFileById(req.tenant.isSuperAdmin ? null : req.tenant.collegeId, fileId);
  if (!record) throw new NotFoundError('File not found');

  const fullPath = path.resolve(uploadRoot, record.RelativePath);
  const normalizedRoot = path.resolve(uploadRoot) + path.sep;
  if (!fullPath.startsWith(normalizedRoot)) {
    throw new NotFoundError('Invalid file path');
  }
  if (!fs.existsSync(fullPath)) throw new NotFoundError('File missing on storage');

  const safeFilename = String(record.OriginalName || 'file').replace(/["\r\n\\]/g, '_');
  res.setHeader('Content-Type', record.MimeType);
  res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);
  return fs.createReadStream(fullPath).pipe(res);
});

module.exports = { uploadFile, downloadFile };
