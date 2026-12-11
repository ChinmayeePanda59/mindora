import { Router } from 'express';
import { getAdminAnalytics } from '../controllers/adminController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { requireDbReady } from '../middleware/dbReadyMiddleware.js';

const router = Router();

router.use(requireDbReady, authenticate, authorizeRoles('admin'));

router.get('/analytics', getAdminAnalytics);

export default router;
