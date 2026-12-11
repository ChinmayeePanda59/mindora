import mongoose from 'mongoose';

export const FOLLOW_UP_OUTCOMES = [
  'check_in_logged',
  'plan_updated',
  'appointment_recommended',
  'escalated_to_counsellor',
  'resolved',
];

const followUpSchema = new mongoose.Schema(
  {
    caseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SupportCase',
      required: true,
      index: true,
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    authorRole: {
      type: String,
      enum: ['mentor', 'counsellor'],
      required: true,
    },
    note: {
      type: String,
      required: [true, 'Follow-up note is required'],
      trim: true,
      maxlength: 2000,
    },
    confidentialNote: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    nextFollowUpDate: {
      type: Date,
      default: null,
    },
    outcome: {
      type: String,
      enum: FOLLOW_UP_OUTCOMES,
      default: 'check_in_logged',
    },
  },
  {
    timestamps: true,
  }
);

export const FollowUp = mongoose.model('FollowUp', followUpSchema);
