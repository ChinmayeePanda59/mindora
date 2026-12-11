import mongoose from 'mongoose';

export const CASE_CATEGORIES = [
  'academic_stress',
  'anxiety_overwhelm',
  'burnout_fatigue',
  'interpersonal',
  'personal_adjustment',
  'crisis_urgent',
  'general',
];

export const CASE_URGENCY = ['low', 'moderate', 'high', 'critical'];

export const CASE_STATUSES = [
  'open',
  'in_review',
  'follow_up_scheduled',
  'escalated',
  'resolved',
];

const supportCaseSchema = new mongoose.Schema(
  {
    caseCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignedRole: {
      type: String,
      enum: ['mentor', 'counsellor', null],
      default: null,
    },
    requestedPath: {
      type: String,
      enum: ['mentor', 'counsellor'],
      required: true,
      default: 'mentor',
    },
    category: {
      type: String,
      enum: CASE_CATEGORIES,
      required: true,
      default: 'general',
    },
    urgency: {
      type: String,
      enum: CASE_URGENCY,
      required: true,
      default: 'moderate',
      index: true,
    },
    isEmergency: {
      type: Boolean,
      default: false,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Support request title is required'],
      trim: true,
      maxlength: 160,
    },
    description: {
      type: String,
      required: [true, 'Description of concern is required'],
      trim: true,
      maxlength: 4000,
    },
    shareRecentCheckIns: {
      type: Boolean,
      default: false,
    },
    consentToAiSummary: {
      type: Boolean,
      default: false,
    },
    consentRecordedAt: {
      type: Date,
      default: null,
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
    },
    escalatedAt: {
      type: Date,
      default: null,
    },
    autoEscalated48h: {
      type: Boolean,
      default: false,
    },
    studentFeedback: {
      helpfulness: {
        type: String,
        enum: ['helpful', 'somewhat_helpful', 'not_helpful', null],
        default: null,
      },
      rating: { type: Number, min: 1, max: 5, default: null },
      feltHeard: { type: Boolean, default: null },
      comment: { type: String, trim: true, maxlength: 1000, default: '' },
      submittedAt: { type: Date, default: null },
    },
    aiSummary: {
      summaryText: { type: String, default: '' },
      keyThemes: { type: [String], default: [] },
      suggestedFirstStep: { type: String, default: '' },
      disclaimer: {
        type: String,
        default:
          'AI summary is an informational aid for campus support staff and does not constitute a clinical diagnosis or automated decision.',
      },
      generatedAt: { type: Date, default: null },
      model: { type: String, default: null },
      status: {
        type: String,
        enum: ['generated', 'unavailable', 'not_requested'],
        default: 'not_requested',
      },
      reason: { type: String, default: '' },
    },
    status: {
      type: String,
      enum: CASE_STATUSES,
      default: 'open',
      index: true,
    },
    firstRespondedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolutionSummary: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    escalatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    escalationReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    escalationHistory: [
      {
        escalatedAt: { type: Date, required: true },
        fromRole: { type: String, enum: ['mentor', 'counsellor', null], default: null },
        toRole: { type: String, enum: ['counsellor'], default: 'counsellor' },
        escalatedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          default: null,
        },
        type: { type: String, enum: ['manual', 'auto_48h'], required: true },
        reason: { type: String, trim: true, maxlength: 1000, default: '' },
      },
    ],
  },
  {
    timestamps: true,
  }
);

supportCaseSchema.index({ assignedTo: 1, status: 1, urgency: -1 });
supportCaseSchema.index({ status: 1, firstRespondedAt: 1, autoEscalated48h: 1, createdAt: 1 });

export const SupportCase = mongoose.model('SupportCase', supportCaseSchema);
