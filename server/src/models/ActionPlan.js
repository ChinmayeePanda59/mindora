import mongoose from 'mongoose';

const actionStepSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    source: {
      type: String,
      enum: ['ai', 'student'],
      default: 'student',
    },
  },
  { _id: true }
);

const actionPlanSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Action plan title is required'],
      trim: true,
      maxlength: 140,
    },
    focusArea: {
      type: String,
      trim: true,
      maxlength: 100,
      default: 'Daily Balance',
    },
    guidanceNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    disclaimer: {
      type: String,
      default:
        'AI-assisted wellbeing suggestions are supportive self-care prompts, not a clinical or mental health diagnosis.',
    },
    steps: {
      type: [actionStepSchema],
      default: [],
    },
    aiGenerated: {
      type: Boolean,
      default: false,
    },
    aiModel: {
      type: String,
      default: null,
    },
    sourceCheckInIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CheckIn',
      },
    ],
    status: {
      type: String,
      enum: ['active', 'completed', 'archived'],
      default: 'active',
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const ActionPlan = mongoose.model('ActionPlan', actionPlanSchema);
