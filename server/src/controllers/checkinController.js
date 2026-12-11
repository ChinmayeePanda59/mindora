import { CheckIn, CHECKIN_CONCERN_CATEGORIES } from '../models/CheckIn.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { computePersonalTrends } from '../services/trendService.js';
import { evaluateEarlyWarnings } from '../services/earlyWarningService.js';
import { generateWeeklyReflection } from '../services/aiService.js';

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

function getDateDaysAgo(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function parseScore(value, fieldName) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 1 || num > 10) {
    throw new AppError(`${fieldName} must be a number between 1 and 10.`, 400, 'INVALID_SCORE');
  }
  return Math.round(num * 10) / 10;
}

export async function createCheckIn(req, res, next) {
  try {
    const {
      moodScore,
      stressScore,
      concernCategory = 'none',
      sleepHours = null,
      energyLevel = null,
      tags = [],
      reflectionNote = '',
      checkInDate = getTodayDateString(),
    } = req.body;

    if (moodScore === undefined || stressScore === undefined) {
      throw new AppError(
        'Both moodScore and stressScore are required.',
        400,
        'MISSING_FIELDS'
      );
    }

    const validatedMood = parseScore(moodScore, 'moodScore');
    const validatedStress = parseScore(stressScore, 'stressScore');

    if (!CHECKIN_CONCERN_CATEGORIES.includes(concernCategory)) {
      throw new AppError(
        `Invalid concernCategory. Allowed: ${CHECKIN_CONCERN_CATEGORIES.join(', ')}.`,
        400,
        'INVALID_CATEGORY'
      );
    }

    let validatedSleep = null;
    if (sleepHours !== null && sleepHours !== undefined && sleepHours !== '') {
      const s = Number(sleepHours);
      if (!Number.isFinite(s) || s < 0 || s > 24) {
        throw new AppError('sleepHours must be between 0 and 24.', 400, 'INVALID_SLEEP');
      }
      validatedSleep = Math.round(s * 10) / 10;
    }

    let validatedEnergy = null;
    if (energyLevel !== null && energyLevel !== undefined && energyLevel !== '') {
      validatedEnergy = parseScore(energyLevel, 'energyLevel');
    }

    const normalizedTags = Array.isArray(tags)
      ? tags
          .map((t) => String(t).trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];

    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(checkInDate))) {
      throw new AppError('checkInDate must use YYYY-MM-DD format.', 400, 'INVALID_DATE');
    }

    const checkIn = await CheckIn.create({
      studentId: req.user.id,
      moodScore: validatedMood,
      stressScore: validatedStress,
      concernCategory,
      sleepHours: validatedSleep,
      energyLevel: validatedEnergy,
      tags: normalizedTags,
      reflectionNote: String(reflectionNote || '').trim(),
      checkInDate: String(checkInDate),
    });

    return res.status(201).json({
      message: 'Daily check-in recorded.',
      checkIn,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMyCheckIns(req, res, next) {
  try {
    const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 180);
    const limit = Math.min(Math.max(Number(req.query.limit) || 60, 1), 200);
    const startDate = getDateDaysAgo(days);

    const checkIns = await CheckIn.find({
      studentId: req.user.id,
      checkInDate: { $gte: startDate },
    })
      .sort({ checkInDate: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    return res.status(200).json({
      count: checkIns.length,
      windowDays: days,
      checkIns,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMyTrends(req, res, next) {
  try {
    const days = Math.min(Math.max(Number(req.query.days) || 30, 7), 180);
    const startDate = getDateDaysAgo(days);

    const checkIns = await CheckIn.find({
      studentId: req.user.id,
      checkInDate: { $gte: startDate },
    })
      .sort({ checkInDate: 1, createdAt: 1 })
      .lean();

    const trends = computePersonalTrends(checkIns, { days });
    const earlyWarning = evaluateEarlyWarnings(checkIns);

    return res.status(200).json({
      trends,
      earlyWarning,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMyEarlyWarnings(req, res, next) {
  try {
    const startDate = getDateDaysAgo(60);

    const checkIns = await CheckIn.find({
      studentId: req.user.id,
      checkInDate: { $gte: startDate },
    })
      .sort({ checkInDate: 1, createdAt: 1 })
      .lean();

    const earlyWarning = evaluateEarlyWarnings(checkIns);

    return res.status(200).json({
      earlyWarning,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMyWeeklyReflection(req, res, next) {
  try {
    const startDate = getDateDaysAgo(14);
    const checkIns = await CheckIn.find({
      studentId: req.user.id,
      checkInDate: { $gte: startDate },
    })
      .sort({ checkInDate: 1, createdAt: 1 })
      .select('checkInDate moodScore stressScore sleepHours energyLevel concernCategory')
      .lean();

    const trends = computePersonalTrends(checkIns, { days: 14 });
    const earlyWarning = evaluateEarlyWarnings(checkIns);
    const reflection = await generateWeeklyReflection({
      recentCheckIns: checkIns,
      trends,
      earlyWarning,
    });

    if (!reflection.available) {
      return res.status(503).json({
        error: 'AI_UNAVAILABLE',
        message: reflection.reason || 'Gemini AI is currently unavailable.',
        reflection,
      });
    }

    return res.status(200).json({ reflection });
  } catch (error) {
    return next(error);
  }
}
