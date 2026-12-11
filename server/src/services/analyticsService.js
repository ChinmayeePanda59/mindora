import { User } from '../models/User.js';
import { SupportCase } from '../models/SupportCase.js';
import { FollowUp } from '../models/FollowUp.js';
import { CheckIn } from '../models/CheckIn.js';

export const PRIVACY_SUPPRESSION_THRESHOLD = 5;

function round1(value) {
  return Math.round(value * 10) / 10;
}

/**
 * Applies k-anonymity small-group suppression (with complementary suppression when
 * exactly one bucket is suppressed) so small student groups cannot be re-identified.
 */
export function applySmallGroupSuppression(
  rows,
  { keyField = 'key', countField = 'count', threshold = PRIVACY_SUPPRESSION_THRESHOLD } = {}
) {
  const normalized = rows.map((row) => ({
    [keyField]: row[keyField] ?? row._id ?? 'unknown',
    count: Number(row[countField] ?? row.count ?? 0),
    suppressed: false,
  }));

  const smallIndices = [];
  for (let i = 0; i < normalized.length; i += 1) {
    if (normalized[i].count > 0 && normalized[i].count < threshold) {
      smallIndices.push(i);
    }
  }

  // Complementary suppression if only 1 small cell exists and another visible cell could allow subtraction
  if (smallIndices.length === 1) {
    let smallestVisibleIdx = -1;
    let smallestVisibleVal = Infinity;
    for (let i = 0; i < normalized.length; i += 1) {
      if (i !== smallIndices[0] && normalized[i].count >= threshold && normalized[i].count < smallestVisibleVal) {
        smallestVisibleVal = normalized[i].count;
        smallestVisibleIdx = i;
      }
    }
    if (smallestVisibleIdx !== -1) {
      smallIndices.push(smallestVisibleIdx);
    }
  }

  const suppressedSet = new Set(smallIndices);

  return normalized.map((item, idx) => {
    if (suppressedSet.has(idx)) {
      return {
        [keyField]: item[keyField],
        count: null,
        suppressed: true,
        displayLabel: `< ${threshold} (suppressed for privacy)`,
      };
    }
    return {
      [keyField]: item[keyField],
      count: item.count,
      suppressed: false,
      displayLabel: String(item.count),
    };
  });
}

export async function getCampusAnalytics({ months = 6 } = {}) {
  const safeMonths = Math.min(Math.max(Number(months) || 6, 1), 24);
  const startMonthDate = new Date();
  startMonthDate.setUTCMonth(startMonthDate.getUTCMonth() - (safeMonths - 1));
  startMonthDate.setUTCDate(1);
  startMonthDate.setUTCHours(0, 0, 0, 0);

  const last30DaysDate = new Date();
  last30DaysDate.setUTCDate(last30DaysDate.getUTCDate() - 30);
  const last30DaysStr = last30DaysDate.toISOString().slice(0, 10);

  const [
    totalRegisteredStudents,
    statusCounts,
    responseTimeStats,
    categoryAgg,
    monthlyAgg,
    totalFollowUps,
    followUpCaseStats,
    emergencyCount,
    checkInParticipationAgg,
    wellbeingTrendsAgg,
    escalationStatsAgg,
  ] = await Promise.all([
    User.countDocuments({ role: 'student', isActive: true }),
    SupportCase.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]),
    SupportCase.aggregate([
      {
        $match: {
          firstRespondedAt: { $ne: null },
        },
      },
      {
        $project: {
          responseMs: { $subtract: ['$firstRespondedAt', '$createdAt'] },
        },
      },
      {
        $group: {
          _id: null,
          avgResponseMs: { $avg: '$responseMs' },
          respondedCount: { $sum: 1 },
        },
      },
    ]),
    SupportCase.aggregate([
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1, _id: 1 } },
    ]),
    SupportCase.aggregate([
      {
        $match: {
          createdAt: { $gte: startMonthDate },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          count: { $sum: 1 },
          resolvedCount: {
            $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    FollowUp.countDocuments(),
    FollowUp.aggregate([
      {
        $group: {
          _id: '$caseId',
        },
      },
      {
        $lookup: {
          from: SupportCase.collection.name,
          localField: '_id',
          foreignField: '_id',
          as: 'caseDoc',
        },
      },
      {
        $unwind: {
          path: '$caseDoc',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $group: {
          _id: null,
          casesWithFollowUps: { $sum: 1 },
          resolvedWithFollowUps: {
            $sum: { $cond: [{ $eq: ['$caseDoc.status', 'resolved'] }, 1, 0] },
          },
        },
      },
    ]),
    SupportCase.countDocuments({
      $or: [{ isEmergency: true }, { urgency: 'critical' }],
    }),
    // Privacy-safe check-in participation (never touches reflectionNote)
    CheckIn.aggregate([
      { $match: { checkInDate: { $gte: last30DaysStr } } },
      {
        $group: {
          _id: '$studentId',
          count: { $sum: 1 },
        },
      },
      {
        $group: {
          _id: null,
          participatingStudents: { $sum: 1 },
          totalCheckIns: { $sum: '$count' },
        },
      },
    ]),
    // Aggregate campus mood/stress trend by month (never exposes individual records)
    CheckIn.aggregate([
      {
        $match: {
          createdAt: { $gte: startMonthDate },
        },
      },
      {
        $group: {
          _id: { $substrBytes: ['$checkInDate', 0, 7] },
          avgMood: { $avg: '$moodScore' },
          avgStress: { $avg: '$stressScore' },
          checkInCount: { $sum: 1 },
          distinctStudents: { $addToSet: '$studentId' },
        },
      },
      {
        $project: {
          avgMood: 1,
          avgStress: 1,
          checkInCount: 1,
          studentCount: { $size: '$distinctStudents' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    // Escalation breakdown (manual vs automatic 48h)
    SupportCase.aggregate([
      {
        $match: {
          $or: [{ status: 'escalated' }, { escalatedAt: { $ne: null } }, { autoEscalated48h: true }],
        },
      },
      {
        $group: {
          _id: null,
          totalEverEscalated: { $sum: 1 },
          auto48hEscalations: {
            $sum: { $cond: [{ $eq: ['$autoEscalated48h', true] }, 1, 0] },
          },
          manualEscalations: {
            $sum: { $cond: [{ $ne: ['$autoEscalated48h', true] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  const statusMap = new Map(statusCounts.map((s) => [s._id, s.count]));
  const openCount = statusMap.get('open') || 0;
  const inReviewCount = statusMap.get('in_review') || 0;
  const followUpScheduledCount = statusMap.get('follow_up_scheduled') || 0;
  const escalatedCount = statusMap.get('escalated') || 0;
  const resolvedCount = statusMap.get('resolved') || 0;
  const inProgressCount = inReviewCount + followUpScheduledCount + escalatedCount;
  const totalSupportCases = openCount + inProgressCount + resolvedCount;

  const avgMs = responseTimeStats[0]?.avgResponseMs ?? null;
  const respondedCaseCount = responseTimeStats[0]?.respondedCount ?? 0;
  const averageFirstResponseTimeHours =
    avgMs !== null ? round1(avgMs / (1000 * 60 * 60)) : null;

  const fuSummary = followUpCaseStats[0] || {
    casesWithFollowUps: 0,
    resolvedWithFollowUps: 0,
  };
  const followUpCompletionRate =
    fuSummary.casesWithFollowUps > 0
      ? round1((fuSummary.resolvedWithFollowUps / fuSummary.casesWithFollowUps) * 100)
      : null;

  const casesByConcernCategory = applySmallGroupSuppression(
    categoryAgg.map((row) => ({ category: row._id, count: row.count })),
    { keyField: 'category', countField: 'count' }
  );

  const monthlySuppressed = applySmallGroupSuppression(
    monthlyAgg.map((row) => ({ month: row._id, count: row.count })),
    { keyField: 'month', countField: 'count' }
  );

  const monthlyByKey = new Map(monthlyAgg.map((r) => [r._id, r]));
  const monthlySupportTrends = monthlySuppressed.map((entry) => {
    const raw = monthlyByKey.get(entry.month);
    const resolvedSuppressed =
      entry.suppressed || (raw && raw.resolvedCount > 0 && raw.resolvedCount < PRIVACY_SUPPRESSION_THRESHOLD);
    return {
      month: entry.month,
      totalCases: entry.count,
      resolvedCases: resolvedSuppressed ? null : (raw?.resolvedCount ?? 0),
      suppressed: entry.suppressed,
      displayLabel: entry.displayLabel,
    };
  });

  const partRow = checkInParticipationAgg?.[0] || {
    participatingStudents: 0,
    totalCheckIns: 0,
  };
  const partSuppressed =
    partRow.participatingStudents > 0 &&
    partRow.participatingStudents < PRIVACY_SUPPRESSION_THRESHOLD;
  const participationRatePercent =
    !partSuppressed && totalRegisteredStudents > 0
      ? round1((partRow.participatingStudents / totalRegisteredStudents) * 100)
      : null;

  const wellbeingSuppressedList = applySmallGroupSuppression(
    (wellbeingTrendsAgg || []).map((row) => ({
      month: row._id,
      count: row.studentCount ?? row.checkInCount ?? 0,
    })),
    { keyField: 'month', countField: 'count' }
  );
  const wellbeingByMonth = new Map((wellbeingTrendsAgg || []).map((r) => [r._id, r]));
  const aggregateWellbeingTrends = wellbeingSuppressedList.map((entry) => {
    const raw = wellbeingByMonth.get(entry.month);
    return {
      month: entry.month,
      avgMood: entry.suppressed || raw?.avgMood == null ? null : round1(raw.avgMood),
      avgStress: entry.suppressed || raw?.avgStress == null ? null : round1(raw.avgStress),
      checkInCount: entry.suppressed ? null : (raw?.checkInCount ?? 0),
      suppressed: entry.suppressed,
      displayLabel: entry.suppressed
        ? entry.displayLabel
        : `Mood ${round1(raw?.avgMood ?? 0)} / Stress ${round1(raw?.avgStress ?? 0)}`,
    };
  });

  const escRaw = escalationStatsAgg?.[0] || {
    totalEverEscalated: 0,
    auto48hEscalations: 0,
    manualEscalations: 0,
  };
  const escTotalSuppressed =
    escRaw.totalEverEscalated > 0 &&
    escRaw.totalEverEscalated < PRIVACY_SUPPRESSION_THRESHOLD;
  const escBreakdownSuppressed = applySmallGroupSuppression(
    [
      { type: 'manual', count: escRaw.manualEscalations },
      { type: 'auto_48h', count: escRaw.auto48hEscalations },
    ],
    { keyField: 'type', countField: 'count' }
  );

  return {
    generatedAt: new Date().toISOString(),
    privacy: {
      aggregatedOnly: true,
      suppressionThreshold: PRIVACY_SUPPRESSION_THRESHOLD,
      note: `Groups with fewer than ${PRIVACY_SUPPRESSION_THRESHOLD} students/cases are suppressed (with complementary suppression) to protect anonymity. Individual records, names, and private notes are never exposed.`,
    },
    overview: {
      totalRegisteredStudents,
      totalSupportCases,
      pendingCases: openCount,
      inProgressCases: inProgressCount,
      resolvedCases: resolvedCount,
      escalatedCases: escalatedCount,
      urgentCases:
        emergencyCount > 0 && emergencyCount < PRIVACY_SUPPRESSION_THRESHOLD
          ? null
          : emergencyCount,
      urgentCasesSuppressed:
        emergencyCount > 0 && emergencyCount < PRIVACY_SUPPRESSION_THRESHOLD,
    },
    checkInParticipation: {
      windowDays: 30,
      participatingStudents: partSuppressed ? null : partRow.participatingStudents,
      totalCheckIns: partSuppressed ? null : partRow.totalCheckIns,
      participationRatePercent,
      suppressed: partSuppressed,
      displayLabel: partSuppressed
        ? `< ${PRIVACY_SUPPRESSION_THRESHOLD} students (suppressed for privacy)`
        : `${partRow.participatingStudents} student(s)`,
    },
    escalationStatistics: {
      currentlyEscalated:
        escalatedCount > 0 && escalatedCount < PRIVACY_SUPPRESSION_THRESHOLD
          ? null
          : escalatedCount,
      totalEverEscalated: escTotalSuppressed ? null : escRaw.totalEverEscalated,
      suppressed: escTotalSuppressed,
      breakdown: escBreakdownSuppressed,
    },
    responseMetrics: {
      averageFirstResponseTimeHours,
      respondedCaseCount,
    },
    followUpMetrics: {
      totalFollowUps,
      casesWithFollowUps: fuSummary.casesWithFollowUps,
      resolvedWithFollowUps: fuSummary.resolvedWithFollowUps,
      followUpCompletionRatePercent: followUpCompletionRate,
    },
    aggregateWellbeingTrends,
    casesByConcernCategory,
    monthlySupportTrends,
  };
}
