import mongoose from 'mongoose';

export const CHECKIN_CONCERN_CATEGORIES = [
  'none',
  'academic_stress',
  'anxiety_overwhelm',
  'burnout_fatigue',
  'interpersonal',
  'personal_adjustment',
  'general',
];

const checkInSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    moodScore: {
      type: Number,
      required: [true, 'Mood score is required'],
      min: 1,
      max: 10,
    },
    stressScore: {
      type: Number,
      required: [true, 'Stress score is required'],
      min: 1,
      max: 10,
    },
    concernCategory: {
      type: String,
      enum: CHECKIN_CONCERN_CATEGORIES,
      default: 'none',
    },
    sleepHours: {
      type: Number,
      min: 0,
      max: 24,
      default: null,
    },
    energyLevel: {
      type: Number,
      min: 1,
      max: 10,
      default: null,
    },
    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 8,
        message: 'A check-in can have at most 8 emotion/context tags',
      },
    },
    reflectionNote: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    checkInDate: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'checkInDate must follow YYYY-MM-DD format'],
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

checkInSchema.index({ studentId: 1, checkInDate: -1 });

export const CheckIn = mongoose.model('CheckIn', checkInSchema);
