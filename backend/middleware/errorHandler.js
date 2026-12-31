const multer = require('multer');

function notFound(req, res, next) {
  next(Object.assign(new Error(`Route not found: ${req.method} ${req.originalUrl}`), { status: 404 }));
}

function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message || 'Internal server error';

  if (err instanceof multer.MulterError) {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'PDF file exceeds the 10 MB size limit.' : err.message;
  }
  if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid invoice identifier.';
  }
  if (err.name === 'MongoNetworkError') {
    status = 503;
    message = 'Database is unavailable.';
  }
  if (status === 500) console.error(err);
  res.status(status).json({ success: false, message, ...(process.env.NODE_ENV !== 'production' && status === 500 ? { detail: err.message } : {}) });
}

module.exports = { notFound, errorHandler };

