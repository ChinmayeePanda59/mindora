import { getDbStatus } from '../config/db.js';

export function requireDbReady(req, res, next) {
  const status = getDbStatus();
  if (!status.connected) {
    return res.status(503).json({
      error: 'DATABASE_UNAVAILABLE',
      message: status.configured
        ? 'Database connection is not active. Verify your MONGO_URI and network access.'
        : 'Database is not configured. Please set MONGO_URI in server/.env.',
    });
  }
  return next();
}
