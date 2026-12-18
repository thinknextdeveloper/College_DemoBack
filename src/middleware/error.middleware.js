const logger = require('../utils/logger');
const { AppError } = require('../utils/appError');

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    code: 'ROUTE_NOT_FOUND',
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, req, res, _next) {
  const isOperational = err instanceof AppError || err.isOperational;
  const statusCode = err.statusCode || (err.name === 'MulterError' ? 400 : 500);
  const code = err.code || (err.name === 'MulterError' ? 'UPLOAD_ERROR' : 'INTERNAL_ERROR');

  if (!isOperational || statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl} -> ${err.message}`, {
      stack: err.stack,
      userId: req.user?.userId,
      collegeId: req.tenant?.collegeId,
    });
  }

  res.status(statusCode).json({
    success: false,
    code,
    message: statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message,
    details: err.details || null,
  });
}

module.exports = { notFoundHandler, errorHandler };
