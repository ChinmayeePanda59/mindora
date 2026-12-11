import { Router } from 'express';
import {
  createCheckIn,
  getMyCheckIns,
  getMyTrends,
  getMyEarlyWarnings,
  getMyWeeklyReflection,
} from '../controllers/checkinController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { requireDbReady } from '../middleware/dbReadyMiddleware.js';

const router = Router();

router.use(requireDbReady, authenticate, authorizeRoles('student'));

router.post('/', createCheckIn);
router.get('/', getMyCheckIns);
router.get('/trends', getMyTrends);
router.get('/alerts', getMyEarlyWarnings);
router.get('/weekly-reflection', getMyWeeklyReflection);

export default router;
