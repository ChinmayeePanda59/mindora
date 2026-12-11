import { FollowUp, FOLLOW_UP_OUTCOMES } from '../models/FollowUp.js';
import { SupportCase } from '../models/SupportCase.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { findLeastLoadedAssignee } from '../services/assignmentService.js';
import { escalateUnansweredCases } from '../services/escalationService.js';

function canAccessCaseForFollowUp(user, supportCase) {
  const studentIdStr = supportCase.studentId?.toString?.();
  const assignedToStr = supportCase.assignedTo?.toString?.();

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

export async function addFollowUp(req, res, next) {
  try {
    const {
      note,
      confidentialNote = '',
      nextFollowUpDate = null,
      outcome = 'check_in_logged',
    } = req.body;

    if (!note || !String(note).trim()) {
      throw new AppError('Follow-up note is required.', 400, 'MISSING_NOTE');
    }

    if (confidentialNote && String(confidentialNote).trim() && req.user.role !== 'counsellor') {
      throw new AppError(
        'Only counsellors may record restricted confidential notes.',
        403,
        'FORBIDDEN'
      );
    }

    if (!FOLLOW_UP_OUTCOMES.includes(outcome)) {
      throw new AppError(
        `Invalid outcome. Allowed: ${FOLLOW_UP_OUTCOMES.join(', ')}.`,
        400,
        'INVALID_OUTCOME'
      );
    }

    const supportCase = await SupportCase.findById(req.params.id);
    if (!supportCase) {
      throw new AppError('Support case not found.', 404, 'CASE_NOT_FOUND');
    }

    if (!canAccessCaseForFollowUp(req.user, supportCase)) {
      throw new AppError(
        'Only authorized assigned staff can record follow-ups on this case.',
        403,
        'FORBIDDEN'
      );
    }

    let parsedNextDate = null;
    if (nextFollowUpDate) {
      parsedNextDate = new Date(nextFollowUpDate);
      if (Number.isNaN(parsedNextDate.getTime())) {
        throw new AppError('Invalid nextFollowUpDate.', 400, 'INVALID_DATE');
      }
    }

    const followUp = await FollowUp.create({
      caseId: supportCase._id,
      authorId: req.user.id,
      authorRole: req.user.role,
      note: String(note).trim(),
      confidentialNote:
        req.user.role === 'counsellor' ? String(confidentialNote || '').trim() : '',
      nextFollowUpDate: parsedNextDate,
      outcome,
    });

    const now = new Date();
    if (!supportCase.assignedTo && req.user.role === 'counsellor') {
      supportCase.assignedTo = req.user.id;
      supportCase.assignedRole = 'counsellor';
    }
    if (!supportCase.firstRespondedAt) {
      supportCase.firstRespondedAt = now;
    }
    supportCase.lastActivityAt = now;

    // Keep unresolved cases open unless staff explicitly marks outcome as 'resolved'
    if (outcome === 'resolved') {
      supportCase.status = 'resolved';
      supportCase.resolvedAt = now;
    } else if (outcome === 'escalated_to_counsellor') {
      const previousRole = supportCase.assignedRole || supportCase.requestedPath || null;
      supportCase.status = 'escalated';
      supportCase.escalatedBy = req.user.id;
      supportCase.escalatedAt = now;
      supportCase.resolvedAt = null;
      const counsellor = await findLeastLoadedAssignee('counsellor');
      supportCase.assignedRole = 'counsellor';
      supportCase.assignedTo = counsellor ? counsellor._id : null;
      supportCase.escalationHistory = [
        ...(supportCase.escalationHistory || []),
        {
          escalatedAt: now,
          fromRole: previousRole,
          toRole: 'counsellor',
          escalatedBy: req.user.id,
          type: 'manual',
          reason: String(note).trim(),
        },
      ];
    } else {
      supportCase.resolvedAt = null;
      if (parsedNextDate) {
        supportCase.status = 'follow_up_scheduled';
      } else if (supportCase.status === 'open') {
        supportCase.status = 'in_review';
      }
    }

    await supportCase.save();

    return res.status(201).json({
      message: 'Follow-up recorded.',
      followUp,
      supportCase,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listCaseFollowUps(req, res, next) {
  try {
    const supportCase = await SupportCase.findById(req.params.id).lean();
    if (!supportCase) {
      throw new AppError('Support case not found.', 404, 'CASE_NOT_FOUND');
    }

    if (!canAccessCaseForFollowUp(req.user, supportCase)) {
      throw new AppError(
        'You do not have permission to view follow-ups for this case.',
        403,
        'FORBIDDEN'
      );
    }

    const rawFollowUps = await FollowUp.find({ caseId: supportCase._id })
      .populate('authorId', 'name role')
      .sort({ createdAt: 1 })
      .lean();

    // Strictly restrict confidential counsellor notes to the counsellor role
    const followUps = rawFollowUps.map((entry) => {
      if (req.user.role === 'counsellor') return entry;
      const { confidentialNote: _hidden, ...safeEntry } = entry;
      return safeEntry;
    });

    return res.status(200).json({
      count: followUps.length,
      followUps,
    });
  } catch (error) {
    return next(error);
  }
}

const HELPFULNESS_OPTIONS = ['helpful', 'somewhat_helpful', 'not_helpful'];

export async function submitStudentFeedback(req, res, next) {
  try {
    const {
      helpfulness = null,
      rating,
      feltHeard,
      comment = '',
      stillNeedsSupport = false,
    } = req.body;

    if (helpfulness !== null && !HELPFULNESS_OPTIONS.includes(helpfulness)) {
      throw new AppError(
        `Invalid helpfulness option. Allowed: ${HELPFULNESS_OPTIONS.join(', ')}.`,
        400,
        'INVALID_FEEDBACK'
      );
    }

    let resolvedRating = rating !== undefined ? Number(rating) : null;
    let resolvedFeltHeard = typeof feltHeard === 'boolean' ? feltHeard : null;

    if (helpfulness && resolvedRating === null) {
      resolvedRating =
        helpfulness === 'helpful' ? 5 : helpfulness === 'somewhat_helpful' ? 3 : 1;
    }
    if (helpfulness && resolvedFeltHeard === null) {
      resolvedFeltHeard = helpfulness !== 'not_helpful';
    }

    if (!Number.isInteger(resolvedRating) || resolvedRating < 1 || resolvedRating > 5) {
      throw new AppError('Rating must be an integer between 1 and 5.', 400, 'INVALID_RATING');
    }

    if (typeof resolvedFeltHeard !== 'boolean') {
      throw new AppError('feltHeard must be true or false.', 400, 'INVALID_FEEDBACK');
    }

    const derivedHelpfulness =
      helpfulness ||
      (resolvedRating >= 4
        ? 'helpful'
        : resolvedRating === 3
          ? 'somewhat_helpful'
          : 'not_helpful');

    const supportCase = await SupportCase.findById(req.params.id);
    if (!supportCase) {
      throw new AppError('Support case not found.', 404, 'CASE_NOT_FOUND');
    }

    if (supportCase.studentId.toString() !== req.user.id) {
      throw new AppError(
        'Only the student who created this case can submit feedback.',
        403,
        'FORBIDDEN'
      );
    }

    const now = new Date();
    supportCase.studentFeedback = {
      helpfulness: derivedHelpfulness,
      rating: resolvedRating,
      feltHeard: resolvedFeltHeard,
      comment: String(comment || '').trim(),
      submittedAt: now,
    };
    supportCase.lastActivityAt = now;

    // If student indicates they still need support, keep/reopen unresolved case
    if (stillNeedsSupport === true && supportCase.status === 'resolved') {
      supportCase.status = 'open';
      supportCase.resolvedAt = null;
    }

    await supportCase.save();

    return res.status(200).json({
      message: 'Thank you for sharing your feedback.',
      supportCase,
    });
  } catch (error) {
    return next(error);
  }
}

export async function triggerOverdueEscalation(req, res, next) {
  try {
    const result = await escalateUnansweredCases();
    return res.status(200).json({
      message: `Escalation check complete. ${result.escalatedCount} overdue case(s) escalated.`,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}
