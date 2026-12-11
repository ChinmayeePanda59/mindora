import { Router } from 'express';
import {
  getStaffOptions,
  createAppointment,
  listAppointments,
  getAppointmentById,
  updateAppointment,
} from '../controllers/appointmentController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { requireDbReady } from '../middleware/dbReadyMiddleware.js';

const router = Router();

router.use(requireDbReady, authenticate);

router.get('/staff-options', authorizeRoles('student'), getStaffOptions);
router.post('/', authorizeRoles('student', 'mentor', 'counsellor'), createAppointment);
router.get('/', authorizeRoles('student', 'mentor', 'counsellor'), listAppointments);
router.get('/:id', authorizeRoles('student', 'mentor', 'counsellor'), getAppointmentById);
router.patch('/:id', authorizeRoles('student', 'mentor', 'counsellor'), updateAppointment);

export default router;
