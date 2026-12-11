import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { register, login, getMe } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDbReady } from '../middleware/dbReadyMiddleware.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'RATE_LIMITED',
    message: 'Too many authentication attempts. Please try again later.',
  },
});

router.post('/register', authLimiter, requireDbReady, register);
router.post('/login', authLimiter, requireDbReady, login);
router.get('/me', requireDbReady, authenticate, getMe);

export default router;
