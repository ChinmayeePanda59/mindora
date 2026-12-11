import { Router } from 'express';
import {
  getMyActionPlans,
  createManualActionPlan,
  generateAiActionPlan,
  toggleActionStep,
  addActionStep,
  getCampusResources,
} from '../controllers/actionPlanController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { requireDbReady } from '../middleware/dbReadyMiddleware.js';

const router = Router();

router.get('/resources', requireDbReady, authenticate, getCampusResources);

router.use(requireDbReady, authenticate, authorizeRoles('student'));

router.get('/', getMyActionPlans);
router.post('/', createManualActionPlan);
router.post('/generate', generateAiActionPlan);
router.post('/:id/steps', addActionStep);
router.patch('/:id/steps/:stepId', toggleActionStep);

export default router;
