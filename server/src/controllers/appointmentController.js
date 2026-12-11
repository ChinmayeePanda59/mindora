import {
  Appointment,
  APPOINTMENT_MODES,
  APPOINTMENT_STATUSES,
} from '../models/Appointment.js';
import { SupportCase } from '../models/SupportCase.js';
import { User } from '../models/User.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { findLeastLoadedAssignee } from '../services/assignmentService.js';

export function parseAndValidateSchedule({ scheduledAt, date, time }) {
  let parsedDate;
  let normalizedDateStr = null;
  let normalizedTimeStr = null;

  if (date || time) {
    if (!date || !time) {
      throw new AppError(
        'Both appointment date (YYYY-MM-DD) and time (HH:MM) are required.',
        400,
        'INVALID_SCHEDULE'
      );
    }
    const dStr = String(date).trim();
    const tStr = String(time).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
      throw new AppError('date must follow YYYY-MM-DD format.', 400, 'INVALID_DATE');
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(tStr)) {
      throw new AppError('time must follow HH:MM (24-hour) format.', 400, 'INVALID_TIME');
    }
    parsedDate = new Date(`${dStr}T${tStr}:00.000Z`);
    normalizedDateStr = dStr;
    normalizedTimeStr = tStr;
  } else if (scheduledAt) {
    parsedDate = new Date(scheduledAt);
    if (!Number.isNaN(parsedDate.getTime())) {
      const iso = parsedDate.toISOString();
      normalizedDateStr = iso.slice(0, 10);
      normalizedTimeStr = iso.slice(11, 16);
    }
  } else {
    throw new AppError(
      'Appointment date and time (scheduledAt or date + time) are required.',
      400,
      'MISSING_SCHEDULE'
    );
  }

  if (Number.isNaN(parsedDate.getTime())) {
    throw new AppError('Invalid appointment date or time.', 400, 'INVALID_SCHEDULE');
  }

  // Allow a tiny 2-minute tolerance for clock skew, reject clearly past timestamps
  if (parsedDate.getTime() < Date.now() - 2 * 60 * 1000) {
    throw new AppError(
      'Appointment date and time must be in the future.',
      400,
      'PAST_APPOINTMENT_TIME'
    );
  }

  return {
    scheduledAt: parsedDate,
    appointmentDate: normalizedDateStr,
    appointmentTime: normalizedTimeStr,
  };
}

function canAccessAppointment(user, appt) {
  const studentId = appt.studentId?._id?.toString?.() || appt.studentId?.toString?.();
  const staffId =
    appt.assignedStaffId?._id?.toString?.() ||
    appt.assignedStaffId?.toString?.() ||
    appt.counsellorId?._id?.toString?.() ||
    appt.counsellorId?.toString?.();

  if (user.role === 'student') {
    return studentId === user.id;
  }
  if (user.role === 'mentor') {
    return staffId === user.id;
  }
  if (user.role === 'counsellor') {
    return (
      staffId === user.id ||
      (!staffId && appt.assignedStaffRole === 'counsellor')
    );
  }
  return false;
}

export async function getStaffOptions(req, res, next) {
  try {
    const staff = await User.find({
      role: { $in: ['mentor', 'counsellor'] },
      isActive: true,
    })
      .select('_id name role department specialization')
      .sort({ role: 1, name: 1 })
      .lean();

    return res.status(200).json({ staff });
  } catch (error) {
    return next(error);
  }
}

export async function createAppointment(req, res, next) {
  try {
    const {
      caseId = null,
      studentId: requestedStudentId = null,
      assignedStaffId = null,
      preferredRole = 'counsellor',
      purpose = '',
      scheduledAt,
      date,
      time,
      durationMins = 45,
      mode = 'in_person',
      locationOrLink = 'Campus Wellbeing Center',
      notes = '',
    } = req.body;

    if (!purpose || String(purpose).trim().length < 3) {
      throw new AppError(
        'Appointment purpose must be at least 3 characters.',
        400,
        'MISSING_PURPOSE'
      );
    }

    if (!APPOINTMENT_MODES.includes(mode)) {
      throw new AppError(
        `Invalid mode. Allowed: ${APPOINTMENT_MODES.join(', ')}.`,
        400,
        'INVALID_MODE'
      );
    }

    const duration = Number(durationMins);
    if (!Number.isFinite(duration) || duration < 15 || duration > 120) {
      throw new AppError('durationMins must be between 15 and 120.', 400, 'INVALID_DURATION');
    }

    const schedule = parseAndValidateSchedule({ scheduledAt, date, time });

    let resolvedStudentId = req.user.id;
    let resolvedStaffId = null;
    let resolvedStaffRole = null;
    let initialStatus = 'requested';

    let linkedCase = null;
    if (caseId) {
      linkedCase = await SupportCase.findById(caseId);
      if (!linkedCase) {
        throw new AppError('Linked support case not found.', 404, 'CASE_NOT_FOUND');
      }
    }

    if (req.user.role === 'student') {
      if (linkedCase && linkedCase.studentId.toString() !== req.user.id) {
        throw new AppError(
          'You can only link appointments to your own support cases.',
          403,
          'FORBIDDEN'
        );
      }

      if (assignedStaffId) {
        const staffUser = await User.findOne({
          _id: assignedStaffId,
          role: { $in: ['mentor', 'counsellor'] },
          isActive: true,
        })
          .select('_id role')
          .lean();

        if (!staffUser) {
          throw new AppError('Selected staff member is not available.', 404, 'STAFF_NOT_FOUND');
        }
        resolvedStaffId = staffUser._id;
        resolvedStaffRole = staffUser.role;
      } else if (linkedCase?.assignedTo) {
        resolvedStaffId = linkedCase.assignedTo;
        resolvedStaffRole = linkedCase.assignedRole || 'counsellor';
      } else {
        const roleChoice = preferredRole === 'mentor' ? 'mentor' : 'counsellor';
        const autoStaff = await findLeastLoadedAssignee(roleChoice);
        resolvedStaffId = autoStaff?._id || null;
        resolvedStaffRole = roleChoice;
      }
    } else {
      // Mentor or Counsellor scheduling directly
      if (linkedCase) {
        const caseAssignee = linkedCase.assignedTo?.toString?.();
        const canStaffUseCase =
          caseAssignee === req.user.id ||
          (req.user.role === 'counsellor' &&
            !caseAssignee &&
            (linkedCase.requestedPath === 'counsellor' ||
              linkedCase.status === 'escalated' ||
              linkedCase.isEmergency));
        if (!canStaffUseCase) {
          throw new AppError(
            'You can only schedule appointments for cases assigned to you.',
            403,
            'FORBIDDEN'
          );
        }
        resolvedStudentId = linkedCase.studentId;
      } else if (requestedStudentId) {
        const hasAssignedCase = await SupportCase.exists({
          studentId: requestedStudentId,
          assignedTo: req.user.id,
        });
        if (!hasAssignedCase) {
          throw new AppError(
            'You can only schedule appointments for students with a case assigned to you.',
            403,
            'FORBIDDEN'
          );
        }
        resolvedStudentId = requestedStudentId;
      } else {
        throw new AppError(
          'caseId or studentId is required when staff creates an appointment.',
          400,
          'MISSING_STUDENT'
        );
      }

      resolvedStaffId = req.user.id;
      resolvedStaffRole = req.user.role;
      initialStatus = 'scheduled';

      if (linkedCase) {
        const now = new Date();
        if (!linkedCase.assignedTo && req.user.role === 'counsellor') {
          linkedCase.assignedTo = req.user.id;
          linkedCase.assignedRole = 'counsellor';
        }
        if (!linkedCase.firstRespondedAt) {
          linkedCase.firstRespondedAt = now;
        }
        if (linkedCase.status !== 'resolved') {
          linkedCase.status = 'follow_up_scheduled';
        }
        linkedCase.lastActivityAt = now;
        await linkedCase.save();
      }
    }

    const appointment = await Appointment.create({
      caseId: linkedCase?._id || null,
      studentId: resolvedStudentId,
      counsellorId: resolvedStaffRole === 'counsellor' ? resolvedStaffId : null,
      assignedStaffId: resolvedStaffId,
      assignedStaffRole: resolvedStaffRole,
      requestedByRole: req.user.role,
      purpose: String(purpose).trim(),
      scheduledAt: schedule.scheduledAt,
      appointmentDate: schedule.appointmentDate,
      appointmentTime: schedule.appointmentTime,
      durationMins: duration,
      mode,
      locationOrLink: String(locationOrLink || 'Campus Wellbeing Center').trim(),
      status: initialStatus,
      notes: String(notes || '').trim(),
    });

    return res.status(201).json({
      message:
        req.user.role === 'student'
          ? 'Appointment request submitted.'
          : 'Appointment scheduled.',
      appointment,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listAppointments(req, res, next) {
  try {
    const { status } = req.query;
    const filter = {};

    if (req.user.role === 'student') {
      filter.studentId = req.user.id;
    } else if (req.user.role === 'mentor') {
      filter.assignedStaffId = req.user.id;
    } else if (req.user.role === 'counsellor') {
      filter.$or = [
        { assignedStaffId: req.user.id },
        { counsellorId: req.user.id },
        { assignedStaffId: null, assignedStaffRole: 'counsellor' },
      ];
    }

    if (status && APPOINTMENT_STATUSES.includes(status)) {
      filter.status = status;
    }

    const appointments = await Appointment.find(filter)
      .populate('studentId', 'name email department yearOfStudy')
      .populate('assignedStaffId', 'name email role specialization')
      .populate('counsellorId', 'name email role specialization')
      .populate('caseId', 'caseCode title status urgency')
      .sort({ scheduledAt: 1 })
      .lean();

    return res.status(200).json({
      count: appointments.length,
      appointments,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAppointmentById(req, res, next) {
  try {
    const appointment = await Appointment.findById(req.params.id)
      .populate('studentId', 'name email department yearOfStudy')
      .populate('assignedStaffId', 'name email role specialization')
      .populate('counsellorId', 'name email role specialization')
      .populate('caseId', 'caseCode title status urgency')
      .lean();

    if (!appointment) {
      throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');
    }

    if (!canAccessAppointment(req.user, appointment)) {
      throw new AppError(
        'You do not have permission to view this appointment.',
        403,
        'FORBIDDEN'
      );
    }

    return res.status(200).json({ appointment });
  } catch (error) {
    return next(error);
  }
}

export async function updateAppointment(req, res, next) {
  try {
    const { action, scheduledAt, date, time, locationOrLink, notes } = req.body;

    const allowedActions = ['accept', 'reschedule', 'complete', 'cancel'];
    if (!action || !allowedActions.includes(action)) {
      throw new AppError(
        `Invalid action. Allowed: ${allowedActions.join(', ')}.`,
        400,
        'INVALID_ACTION'
      );
    }

    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');
    }

    if (!canAccessAppointment(req.user, appointment)) {
      throw new AppError(
        'You do not have permission to modify this appointment.',
        403,
        'FORBIDDEN'
      );
    }

    if (req.user.role === 'student' && action !== 'cancel') {
      throw new AppError(
        'Students can only cancel their own appointments; staff handle acceptance and rescheduling.',
        403,
        'FORBIDDEN'
      );
    }

    if (appointment.status === 'cancelled' || appointment.status === 'completed') {
      throw new AppError(
        `Cannot modify an appointment that is already ${appointment.status}.`,
        400,
        'IMMUTABLE_APPOINTMENT'
      );
    }

    // Claim unassigned counsellor appointment on staff action
    if (!appointment.assignedStaffId && req.user.role === 'counsellor') {
      appointment.assignedStaffId = req.user.id;
      appointment.assignedStaffRole = 'counsellor';
      appointment.counsellorId = req.user.id;
    }

    if (action === 'accept') {
      appointment.status = 'confirmed';
    } else if (action === 'reschedule') {
      const nextSchedule = parseAndValidateSchedule({ scheduledAt, date, time });
      appointment.scheduledAt = nextSchedule.scheduledAt;
      appointment.appointmentDate = nextSchedule.appointmentDate;
      appointment.appointmentTime = nextSchedule.appointmentTime;
      appointment.status = 'rescheduled';
    } else if (action === 'complete') {
      appointment.status = 'completed';
    } else if (action === 'cancel') {
      appointment.status = 'cancelled';
    }

    if (typeof locationOrLink === 'string' && locationOrLink.trim()) {
      appointment.locationOrLink = locationOrLink.trim();
    }
    if (typeof notes === 'string') {
      appointment.notes = notes.trim();
    }

    await appointment.save();

    return res.status(200).json({
      message: `Appointment ${appointment.status}.`,
      appointment,
    });
  } catch (error) {
    return next(error);
  }
}
