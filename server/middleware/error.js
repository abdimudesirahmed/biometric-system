function notFound(req, res, next) {
  res.status(404).json({ error: { code: "NOT_FOUND", message: `Route ${req.method} ${req.originalUrl} not found` } });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Normalize Multer and upload errors to 400
  if (err && typeof err.code === 'string' && (err.code.startsWith('LIMIT_') || err.code === 'INVALID_FILE_TYPE')) {
    err.status = 400;
  }
  const status = err.status || err.statusCode || 500;
  const code = err.code || (status === 400 ? "BAD_REQUEST" : "INTERNAL_ERROR");
  const message = err.expose ? err.message : (status === 500 ? "Server error" : err.message || "Error");
  const details = err.details || undefined;
  if (status >= 500) {
    // Basic logging; consider using a logger in production
    // Avoid leaking sensitive info in response
    // eslint-disable-next-line no-console
    console.error(err);
  }
  res.status(status).json({ error: { code, message, details } });
}

module.exports = { notFound, errorHandler };


