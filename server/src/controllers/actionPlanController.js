import { ActionPlan } from '../models/ActionPlan.js';
import { CheckIn } from '../models/CheckIn.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { evaluateEarlyWarnings } from '../services/earlyWarningService.js';
import {
  generateActionPlanSuggestions,
  suggestCampusResources,
} from '../services/aiService.js';
import { getCampusResources as getCampusDirectory } from '../services/campusResources.js';

export async function getMyActionPlans(req, res, next) {
  try {
    const plans = await ActionPlan.find({ studentId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean();

    return res.status(200).json({ plans });
  } catch (error) {
    return next(error);
  }
}

export async function createManualActionPlan(req, res, next) {
  try {
    const { title, focusArea = 'Daily Balance', guidanceNote = '', steps = [] } = req.body;

    if (!title || !String(title).trim()) {
      throw new AppError('Action plan title is required.', 400, 'MISSING_TITLE');
    }

    const formattedSteps = Array.isArray(steps)
      ? steps
          .map((s) => (typeof s === 'string' ? s : s?.text))
          .map((text) => String(text || '').trim())
          .filter(Boolean)
          .slice(0, 10)
          .map((text) => ({ text, completed: false, source: 'student' }))
      : [];

    if (formattedSteps.length === 0) {
      throw new AppError('Provide at least one action step.', 400, 'MISSING_STEPS');
    }

    const plan = await ActionPlan.create({
      studentId: req.user.id,
      title: String(title).trim(),
      focusArea: String(focusArea || 'Daily Balance').trim(),
      guidanceNote: String(guidanceNote || '').trim(),
      steps: formattedSteps,
      aiGenerated: false,
    });

    return res.status(201).json({
      message: 'Action plan created.',
      plan,
    });
  } catch (error) {
    return next(error);
  }
}

export async function generateAiActionPlan(req, res, next) {
  try {
    const { focusGoal = '', mode = 'general', save = true } = req.body || {};

    const recentCheckIns = await CheckIn.find({ studentId: req.user.id })
      .sort({ checkInDate: -1, createdAt: -1 })
      .limit(10)
      .lean();

    const earlyWarning = evaluateEarlyWarnings(recentCheckIns);
    const aiResult = await generateActionPlanSuggestions({
      recentCheckIns,
      earlyWarning,
      focusGoal,
      mode,
    });

    if (!aiResult.available || !aiResult.data) {
      return res.status(503).json({
        error: 'AI_UNAVAILABLE',
        message:
          aiResult.reason ||
          'Gemini AI suggestions are currently unavailable. You can still create a personal action plan manually.',
        aiStatus: {
          available: false,
          status: aiResult.status,
          reason: aiResult.reason,
        },
        disclaimer: aiResult.disclaimer,
      });
    }

    let savedPlan = null;
    if (save !== false) {
      savedPlan = await ActionPlan.create({
        studentId: req.user.id,
        title: aiResult.data.title,
        focusArea: aiResult.data.focusArea,
        guidanceNote: aiResult.data.guidanceNote,
        disclaimer: aiResult.disclaimer,
        steps: aiResult.data.steps.map((text) => ({
          text,
          completed: false,
          source: 'ai',
        })),
        aiGenerated: true,
        aiModel: aiResult.model,
        sourceCheckInIds: recentCheckIns.map((c) => c._id),
      });
    }

    return res.status(save !== false ? 201 : 200).json({
      message: 'AI-assisted action plan generated.',
      plan: savedPlan,
      suggestion: aiResult.data,
      aiStatus: {
        available: true,
        status: aiResult.status,
        model: aiResult.model,
      },
      disclaimer: aiResult.disclaimer,
    });
  } catch (error) {
    return next(error);
  }
}

export async function toggleActionStep(req, res, next) {
  try {
    const { id, stepId } = req.params;
    const plan = await ActionPlan.findOne({ _id: id, studentId: req.user.id });

    if (!plan) {
      throw new AppError('Action plan not found.', 404, 'PLAN_NOT_FOUND');
    }

    const step = plan.steps.id(stepId);
    if (!step) {
      throw new AppError('Action step not found.', 404, 'STEP_NOT_FOUND');
    }

    const nextCompleted =
      typeof req.body?.completed === 'boolean' ? req.body.completed : !step.completed;
    step.completed = nextCompleted;
    step.completedAt = nextCompleted ? new Date() : null;

    const allCompleted =
      plan.steps.length > 0 && plan.steps.every((item) => item.completed);
    plan.status = allCompleted ? 'completed' : 'active';

    await plan.save();

    return res.status(200).json({
      message: 'Action step updated.',
      plan,
    });
  } catch (error) {
    return next(error);
  }
}

export async function addActionStep(req, res, next) {
  try {
    const { id } = req.params;
    const { text } = req.body;

    if (!text || !String(text).trim()) {
      throw new AppError('Step text is required.', 400, 'MISSING_STEP_TEXT');
    }

    const plan = await ActionPlan.findOne({ _id: id, studentId: req.user.id });
    if (!plan) {
      throw new AppError('Action plan not found.', 404, 'PLAN_NOT_FOUND');
    }

    if (plan.steps.length >= 12) {
      throw new AppError('An action plan can have at most 12 steps.', 400, 'STEP_LIMIT');
    }

    plan.steps.push({
      text: String(text).trim(),
      completed: false,
      source: 'student',
    });
    plan.status = 'active';
    await plan.save();

    return res.status(200).json({
      message: 'Step added to action plan.',
      plan,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getCampusResources(req, res, next) {
  try {
    const includeAi = req.query.includeAi === 'true';
    const category = String(req.query.category || 'general');
    const concernContext = String(req.query.context || '');

    if (!includeAi) {
      return res.status(200).json({
        directory: getCampusDirectory(),
        aiRecommendations: [],
        aiStatus: { available: null, status: 'not_requested' },
      });
    }

    const result = await suggestCampusResources({ category, concernContext });
    return res.status(200).json({
      directory: result.directory,
      aiRecommendations: result.aiRecommendations,
      aiStatus: {
        available: result.available,
        status: result.status,
        reason: result.reason || null,
        model: result.model || null,
      },
      disclaimer: result.disclaimer,
    });
  } catch (error) {
    return next(error);
  }
}
