import mongoose from 'mongoose';

export const APPOINTMENT_MODES = ['in_person', 'video', 'phone'];
export const APPOINTMENT_STATUSES = [
  'requested',
  'scheduled',
  'confirmed',
  'rescheduled',
  'completed',
  'cancelled',
];

const appointmentSchema = new mongoose.Schema(
  {
    caseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SupportCase',
      default: null,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    counsellorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignedStaffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignedStaffRole: {
      type: String,
      enum: ['mentor', 'counsellor', null],
      default: null,
    },
    requestedByRole: {
      type: String,
      enum: ['student', 'mentor', 'counsellor'],
      default: 'student',
    },
    purpose: {
      type: String,
      trim: true,
      maxlength: 500,
      default: 'Wellbeing Support Session',
    },
    scheduledAt: {
      type: Date,
      required: [true, 'Appointment date and time are required'],
    },
    appointmentDate: {
      type: String,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'appointmentDate must follow YYYY-MM-DD format'],
      default: null,
    },
    appointmentTime: {
      type: String,
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'appointmentTime must follow HH:MM 24h format'],
      default: null,
    },
    durationMins: {
      type: Number,
      default: 45,
      min: 15,
      max: 120,
    },
    mode: {
      type: String,
      enum: APPOINTMENT_MODES,
      default: 'in_person',
    },
    locationOrLink: {
      type: String,
      trim: true,
      maxlength: 300,
      default: 'Campus Wellbeing Center',
    },
    status: {
      type: String,
      enum: APPOINTMENT_STATUSES,
      default: 'scheduled',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

export const Appointment = mongoose.model('Appointment', appointmentSchema);
