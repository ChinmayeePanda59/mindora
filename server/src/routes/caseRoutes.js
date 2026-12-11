import { Router } from 'express';
import {
  createSupportCase,
  listSupportCases,
  getSupportCaseById,
  updateSupportCaseStatus,
} from '../controllers/caseController.js';
import {
  addFollowUp,
  listCaseFollowUps,
  submitStudentFeedback,
  triggerOverdueEscalation,
} from '../controllers/followUpController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { requireDbReady } from '../middleware/dbReadyMiddleware.js';

const router = Router();

router.use(requireDbReady, authenticate);

router.post('/', authorizeRoles('student'), createSupportCase);
router.post('/escalate-overdue', authorizeRoles('counsellor', 'admin'), triggerOverdueEscalation);
router.get('/', authorizeRoles('student', 'mentor', 'counsellor'), listSupportCases);
router.get('/:id', authorizeRoles('student', 'mentor', 'counsellor'), getSupportCaseById);
router.patch('/:id/status', authorizeRoles('mentor', 'counsellor'), updateSupportCaseStatus);
router.get('/:id/followups', authorizeRoles('student', 'mentor', 'counsellor'), listCaseFollowUps);
router.post('/:id/followups', authorizeRoles('mentor', 'counsellor'), addFollowUp);
router.post('/:id/feedback', authorizeRoles('student'), submitStudentFeedback);

export default router;
