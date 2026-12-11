import {
  SupportCase,
  CASE_CATEGORIES,
  CASE_URGENCY,
  CASE_STATUSES,
} from '../models/SupportCase.js';
import { CheckIn } from '../models/CheckIn.js';
import { AppError } from '../middleware/errorMiddleware.js';
import {
  generateUniqueCaseCode,
  findLeastLoadedAssignee,
} from '../services/assignmentService.js';
import { generateConcernSummary } from '../services/aiService.js';
import { CAMPUS_RESOURCES } from '../services/campusResources.js';

const URGENCY_RANK = { critical: 4, high: 3, moderate: 2, low: 1 };

function canViewCase(user, supportCase) {
  const studentIdStr =
    supportCase.studentId?._id?.toString?.() || supportCase.studentId?.toString?.();
  const assignedToStr =
    supportCase.assignedTo?._id?.toString?.() || supportCase.assignedTo?.toString?.();

  if (user.role === 'student') {
    return studentIdStr === user.id;
  }
  if (user.role === 'mentor') {
    return assignedToStr === user.id;
  }
  if (user.role === 'counsellor') {
    return (
      assignedToStr === user.id ||
      (supportCase.assignedTo == null &&
        (supportCase.requestedPath === 'counsellor' ||
          supportCase.isEmergency ||
          supportCase.status === 'escalated'))
    );
  }
  return false;
}

export async function createSupportCase(req, res, next) {
  try {
    const {
      title,
      description,
      category = 'general',
      urgency = 'moderate',
      requestedPath = 'mentor',
      isEmergency = false,
      shareRecentCheckIns = false,
      consentToAiSummary = false,
    } = req.body;

    const emergencyFlag = Boolean(isEmergency);
    const effectiveTitle = emergencyFlag
      ? String(title || 'Immediate Support Requested (I Need Help Now)').trim()
      : String(title || '').trim();

    if (!effectiveTitle || !description || !String(description).trim()) {
      throw new AppError(
        'Support request title and description are required.',
        400,
        'MISSING_FIELDS'
      );
    }

    const effectiveCategory = emergencyFlag ? 'crisis_urgent' : category;
    if (!CASE_CATEGORIES.includes(effectiveCategory)) {
      throw new AppError(
        `Invalid category. Allowed: ${CASE_CATEGORIES.join(', ')}.`,
        400,
        'INVALID_CATEGORY'
      );
    }

    const effectiveUrgency = emergencyFlag ? 'critical' : urgency;
    if (!CASE_URGENCY.includes(effectiveUrgency)) {
      throw new AppError(
        `Invalid urgency. Allowed: ${CASE_URGENCY.join(', ')}.`,
        400,
        'INVALID_URGENCY'
      );
    }

    // Emergency requests and high/critical requests route directly to a Counsellor
    const effectivePath =
      emergencyFlag || effectiveUrgency === 'critical'
        ? 'counsellor'
        : requestedPath === 'counsellor'
          ? 'counsellor'
          : 'mentor';

    const caseCode = await generateUniqueCaseCode();
    const assignee = await findLeastLoadedAssignee(effectivePath);
    const now = new Date();
    const hasConsent = Boolean(shareRecentCheckIns) || Boolean(consentToAiSummary);

    let aiSummary = {
      summaryText: '',
      keyThemes: [],
      suggestedFirstStep: '',
      generatedAt: null,
      model: null,
      status: 'not_requested',
      reason: 'Student did not request AI summary generation.',
    };

    let recentCheckIns = [];
    if (shareRecentCheckIns) {
      recentCheckIns = await CheckIn.find({ studentId: req.user.id })
        .sort({ checkInDate: -1, createdAt: -1 })
        .limit(7)
        .select('checkInDate moodScore stressScore concernCategory')
        .lean();
    }

    if (consentToAiSummary) {
      const summaryResult = await generateConcernSummary({
        supportCase: {
          category: effectiveCategory,
          urgency: effectiveUrgency,
          title: effectiveTitle,
          description: String(description).trim(),
          shareRecentCheckIns: Boolean(shareRecentCheckIns),
        },
        recentCheckIns,
        consentGranted: true,
      });

      if (summaryResult.available && summaryResult.data) {
        aiSummary = {
          summaryText: summaryResult.data.summaryText,
          keyThemes: summaryResult.data.keyThemes,
          suggestedFirstStep: summaryResult.data.suggestedFirstStep,
          generatedAt: summaryResult.generatedAt,
          model: summaryResult.model,
          status: 'generated',
          reason: '',
        };
      } else {
        aiSummary = {
          summaryText: '',
          keyThemes: [],
          suggestedFirstStep: '',
          generatedAt: null,
          model: null,
          status: 'unavailable',
          reason: summaryResult.reason || 'Gemini AI service unavailable.',
        };
      }
    }

    const createdCase = await SupportCase.create({
      caseCode,
      studentId: req.user.id,
      assignedTo: assignee?._id || null,
      assignedRole: assignee ? effectivePath : null,
      requestedPath: effectivePath,
      category: effectiveCategory,
      urgency: effectiveUrgency,
      isEmergency: emergencyFlag,
      title: effectiveTitle,
      description: String(description).trim(),
      shareRecentCheckIns: Boolean(shareRecentCheckIns),
      consentToAiSummary: Boolean(consentToAiSummary),
      consentRecordedAt: hasConsent ? now : null,
      aiSummary,
      status: 'open',
      lastActivityAt: now,
    });

    const helplineResource = CAMPUS_RESOURCES.find((r) => r.id === 'campus_247_helpline');

    return res.status(201).json({
      message: emergencyFlag
        ? 'Urgent support case created and routed for immediate human attention.'
        : 'Support request created.',
      supportCase: createdCase,
      assignment: assignee
        ? {
            assigned: true,
            assigneeName: assignee.name,
            assigneeRole: effectivePath,
          }
        : {
            assigned: false,
            assigneeRole: effectivePath,
            note: `No active ${effectivePath} account available yet; case queued in ${effectivePath} intake.`,
          },
      crisisResources: emergencyFlag ? [helplineResource] : undefined,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listSupportCases(req, res, next) {
  try {
    const { status } = req.query;
    const filter = {};

    if (req.user.role === 'student') {
      filter.studentId = req.user.id;
    } else if (req.user.role === 'mentor') {
      filter.assignedTo = req.user.id;
    } else if (req.user.role === 'counsellor') {
      filter.$or = [
        { assignedTo: req.user.id },
        {
          assignedTo: null,
          $or: [
            { requestedPath: 'counsellor' },
            { isEmergency: true },
            { status: 'escalated' },
          ],
        },
      ];
    }

    if (status && CASE_STATUSES.includes(status)) {
      filter.status = status;
    }

    const cases = await SupportCase.find(filter)
      .populate('studentId', 'name email department yearOfStudy')
      .populate('assignedTo', 'name email role specialization')
      .sort({ isEmergency: -1, createdAt: -1 })
      .lean();

    // Sort open/urgent cases first for staff queues
    if (req.user.role !== 'student') {
      cases.sort((a, b) => {
        if (a.status === 'resolved' && b.status !== 'resolved') return 1;
        if (a.status !== 'resolved' && b.status === 'resolved') return -1;
        if (a.isEmergency !== b.isEmergency) return a.isEmergency ? -1 : 1;
        const rankDiff = (URGENCY_RANK[b.urgency] || 0) - (URGENCY_RANK[a.urgency] || 0);
        if (rankDiff !== 0) return rankDiff;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
    }

    return res.status(200).json({
      count: cases.length,
      cases,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getSupportCaseById(req, res, next) {
  try {
    const supportCase = await SupportCase.findById(req.params.id)
      .populate('studentId', 'name email department yearOfStudy')
      .populate('assignedTo', 'name email role specialization')
      .lean();

    if (!supportCase) {
      throw new AppError('Support case not found.', 404, 'CASE_NOT_FOUND');
    }

    if (!canViewCase(req.user, supportCase)) {
      throw new AppError('You do not have permission to view this support case.', 403, 'FORBIDDEN');
    }

    // Only expose numeric check-in summary (NEVER private reflectionNote) if student consented
    let consentedCheckInSummary = null;
    if (supportCase.shareRecentCheckIns) {
      const studentObjectId = supportCase.studentId?._id || supportCase.studentId;
      consentedCheckInSummary = await CheckIn.find({ studentId: studentObjectId })
        .sort({ checkInDate: -1, createdAt: -1 })
        .limit(7)
        .select('checkInDate moodScore stressScore sleepHours energyLevel concernCategory')
        .lean();
    }

    return res.status(200).json({
      supportCase,
      consentedCheckInSummary,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateSupportCaseStatus(req, res, next) {
  try {
    const { status, resolutionSummary = '', escalationReason = '' } = req.body;

    if (!status || !CASE_STATUSES.includes(status)) {
      throw new AppError(
        `Invalid status. Allowed: ${CASE_STATUSES.join(', ')}.`,
        400,
        'INVALID_STATUS'
      );
    }

    const supportCase = await SupportCase.findById(req.params.id);
    if (!supportCase) {
      throw new AppError('Support case not found.', 404, 'CASE_NOT_FOUND');
    }

    if (!canViewCase(req.user, supportCase)) {
      throw new AppError(
        'Only the assigned mentor or counsellor can update this case.',
        403,
        'FORBIDDEN'
      );
    }

    const now = new Date();

    // Claim unassigned counsellor queue case on first staff action
    if (!supportCase.assignedTo && req.user.role === 'counsellor') {
      supportCase.assignedTo = req.user.id;
      supportCase.assignedRole = 'counsellor';
    }

    if (!supportCase.firstRespondedAt) {
      supportCase.firstRespondedAt = now;
    }

    supportCase.status = status;
    supportCase.lastActivityAt = now;

    if (status === 'resolved') {
      supportCase.resolvedAt = now;
      if (resolutionSummary) {
        supportCase.resolutionSummary = String(resolutionSummary).trim();
      }
    } else {
      supportCase.resolvedAt = null;
    }

    if (status === 'escalated') {
      const previousRole = supportCase.assignedRole || supportCase.requestedPath || null;
      const reason = String(escalationReason || '').trim();
      supportCase.escalatedBy = req.user.id;
      supportCase.escalatedAt = now;
      supportCase.escalationReason = reason;
      const counsellor = await findLeastLoadedAssignee('counsellor');
      if (counsellor) {
        supportCase.assignedTo = counsellor._id;
        supportCase.assignedRole = 'counsellor';
      } else {
        supportCase.assignedTo = null;
        supportCase.assignedRole = 'counsellor';
      }
      supportCase.escalationHistory = [
        ...(supportCase.escalationHistory || []),
        {
          escalatedAt: now,
          fromRole: previousRole,
          toRole: 'counsellor',
          escalatedBy: req.user.id,
          type: 'manual',
          reason,
        },
      ];
    }

    await supportCase.save();

    return res.status(200).json({
      message: `Support case updated to "${status}".`,
      supportCase,
    });
  } catch (error) {
    return next(error);
  }
}
