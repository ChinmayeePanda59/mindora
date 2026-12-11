import { SupportCase } from '../models/SupportCase.js';
import { getDbStatus } from '../config/db.js';
import { findLeastLoadedAssignee } from './assignmentService.js';

export const UNANSWERED_ESCALATION_HOURS = 48;

export function isOverdueUnanswered(
  supportCase,
  now = new Date(),
  hoursThreshold = UNANSWERED_ESCALATION_HOURS
) {
  if (!supportCase || supportCase.status === 'resolved') return false;
  if (supportCase.firstRespondedAt) return false;
  const createdAt = new Date(supportCase.createdAt);
  if (Number.isNaN(createdAt.getTime())) return false;
  const elapsedMs = now.getTime() - createdAt.getTime();
  return elapsedMs >= hoursThreshold * 60 * 60 * 1000;
}

/**
 * Escalates unanswered open cases older than 48 hours to a Counsellor atomically
 * so concurrent ticks or server restarts never create duplicate escalations,
 * while keeping unresolved cases open (resolvedAt remains null).
 */
export async function escalateUnansweredCases({
  now = new Date(),
  hoursThreshold = UNANSWERED_ESCALATION_HOURS,
} = {}) {
  const cutoff = new Date(now.getTime() - hoursThreshold * 60 * 60 * 1000);

  const candidates = await SupportCase.find({
    status: 'open',
    firstRespondedAt: null,
    autoEscalated48h: { $ne: true },
    createdAt: { $lte: cutoff },
  });

  if (!candidates || candidates.length === 0) {
    return { escalatedCount: 0, escalatedCaseCodes: [] };
  }

  const escalatedCaseCodes = [];
  const reason = `Automatically escalated after ${hoursThreshold} hours without initial staff response.`;

  for (const candidate of candidates) {
    const counsellor = await findLeastLoadedAssignee('counsellor');
    const historyEntry = {
      escalatedAt: now,
      fromRole: candidate.assignedRole || candidate.requestedPath || null,
      toRole: 'counsellor',
      escalatedBy: null,
      type: 'auto_48h',
      reason,
    };

    const updated = await SupportCase.findOneAndUpdate(
      {
        _id: candidate._id,
        status: 'open',
        firstRespondedAt: null,
        autoEscalated48h: { $ne: true },
      },
      {
        $set: {
          status: 'escalated',
          autoEscalated48h: true,
          escalatedAt: now,
          lastActivityAt: now,
          resolvedAt: null,
          escalationReason: reason,
          assignedRole: 'counsellor',
          assignedTo: counsellor ? counsellor._id : null,
        },
        $push: {
          escalationHistory: historyEntry,
        },
      },
      { new: true }
    );

    if (updated) {
      escalatedCaseCodes.push(updated.caseCode);
    }
  }

  return {
    escalatedCount: escalatedCaseCodes.length,
    escalatedCaseCodes,
  };
}

/**
 * Starts a resilient server-side scheduler that catches overdue cases immediately
 * on startup (safe across restarts) and runs on a recurring interval without overlap.
 */
export function startEscalationScheduler({
  intervalMs = 15 * 60 * 1000,
  runOnStart = true,
  escalateFn = escalateUnansweredCases,
  isDbConnectedFn = () => getDbStatus().connected,
} = {}) {
  let isRunning = false;

  const runSweep = async () => {
    if (isRunning || !isDbConnectedFn()) return null;
    isRunning = true;
    try {
      const result = await escalateFn();
      if (result.escalatedCount > 0) {
        console.log(
          `[MINDORA ESCALATION] Auto-escalated ${result.escalatedCount} overdue case(s): ${result.escalatedCaseCodes.join(', ')}`
        );
      }
      return result;
    } catch (error) {
      console.error('[MINDORA ESCALATION] Scheduled sweep failed:', error.message);
      return null;
    } finally {
      isRunning = false;
    }
  };

  if (runOnStart) {
    runSweep();
  }

  const timer = setInterval(runSweep, intervalMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  return {
    runSweep,
    stop: () => clearInterval(timer),
  };
}
