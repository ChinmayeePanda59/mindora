export class AppError extends Error {
  constructor(message, statusCode = 400, code = 'BAD_REQUEST') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found.`,
  });
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.code,
      message: err.message,
    });
  }

  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: details[0] || 'Validation failed.',
      details,
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      error: 'INVALID_ID',
      message: `Invalid identifier for ${err.path}.`,
    });
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({
      error: 'DUPLICATE_ENTRY',
      message: `An account or record with this ${field} already exists.`,
    });
  }

  console.error('[MINDORA ERROR]', err.message);
  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    error: 'INTERNAL_ERROR',
    message:
      process.env.NODE_ENV === 'production' && statusCode >= 500
        ? 'An unexpected server error occurred.'
        : err.message || 'An unexpected server error occurred.',
  });
}
