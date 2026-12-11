const NON_DIAGNOSTIC_DISCLAIMER =
  'Rule-based wellbeing reflection derived solely from your self-reported check-ins. It is not a medical or mental health diagnosis.';

function round1(num) {
  return Math.round(num * 10) / 10;
}

function avg(arr) {
  if (!arr.length) return null;
  return round1(arr.reduce((sum, n) => sum + n, 0) / arr.length);
}

function sortChronological(checkIns) {
  return [...checkIns].sort((a, b) => {
    if (a.checkInDate !== b.checkInDate) {
      return a.checkInDate < b.checkInDate ? -1 : 1;
    }
    return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
  });
}

function countTrailingConsecutiveIncreases(values) {
  if (values.length < 2) return 0;
  let streak = 0;
  for (let i = values.length - 1; i > 0; i -= 1) {
    if (values[i] > values[i - 1]) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Evaluates a student's self-reported check-ins transparently against their own baseline.
 * Never diagnoses, labels, or makes clinical decisions.
 */
export function evaluateEarlyWarnings(checkIns) {
  const ordered = sortChronological(checkIns || []);

  if (ordered.length === 0) {
    return {
      status: 'no_data',
      baselineReady: false,
      baseline: null,
      recentWindow: null,
      alerts: [],
      disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
    };
  }

  const recentCount = Math.min(3, ordered.length);
  const recentSlice = ordered.slice(-recentCount);
  const baselineSlice = ordered.slice(0, Math.max(0, ordered.length - recentCount));

  const recentStressAvg = avg(recentSlice.map((c) => c.stressScore));
  const recentMoodAvg = avg(recentSlice.map((c) => c.moodScore));
  const baselineReady = baselineSlice.length >= 3;

  const baselineStressAvg = baselineReady
    ? avg(baselineSlice.map((c) => c.stressScore))
    : null;
  const baselineMoodAvg = baselineReady
    ? avg(baselineSlice.map((c) => c.moodScore))
    : null;

  const alerts = [];

  // Rule 1: Repeated consecutive increases in self-reported stress
  const stressSeries = ordered.map((c) => c.stressScore);
  const consecutiveIncreases = countTrailingConsecutiveIncreases(stressSeries);
  if (consecutiveIncreases >= 2 && ordered[ordered.length - 1].stressScore >= 6) {
    const recentSequence = ordered.slice(-(consecutiveIncreases + 1)).map((c) => c.stressScore);
    alerts.push({
      ruleId: 'CONSECUTIVE_STRESS_RISE',
      severity: consecutiveIncreases >= 3 || recentSequence[recentSequence.length - 1] >= 8 ? 'elevated' : 'attention',
      title: 'Repeated increase in self-reported stress',
      explanation: `Your last ${recentSequence.length} check-ins show steadily rising self-reported stress (${recentSequence.join(' -> ')}).`,
      metrics: {
        consecutiveIncreases,
        sequence: recentSequence,
        recentStressAvg,
        baselineStressAvg,
      },
      suggestedAction:
        'Consider scheduling light recovery breaks or reaching out to a faculty mentor or campus counsellor for support.',
      disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
    });
  }

  // Rule 2: Recent stress elevated relative to personal baseline
  if (baselineReady && baselineStressAvg !== null) {
    const stressDelta = round1(recentStressAvg - baselineStressAvg);
    if (stressDelta >= 1.5 && recentStressAvg >= 6) {
      alerts.push({
        ruleId: 'STRESS_ABOVE_BASELINE',
        severity: stressDelta >= 2.5 || recentStressAvg >= 8 ? 'elevated' : 'attention',
        title: 'Recent stress is higher than your personal baseline',
        explanation: `Your recent ${recentSlice.length}-entry stress average (${recentStressAvg}/10) is ${stressDelta} points higher than your earlier personal baseline (${baselineStressAvg}/10 from ${baselineSlice.length} check-ins).`,
        metrics: {
          recentStressAvg,
          baselineStressAvg,
          stressDelta,
          baselineCount: baselineSlice.length,
        },
        suggestedAction:
          'Review what has changed in your workload or routine recently, and consider opening a support request if it feels heavy.',
        disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
      });
    }

    // Rule 3: Noticeable mood dip combined with high stress compared to personal baseline
    const moodDelta = round1(recentMoodAvg - baselineMoodAvg);
    if (moodDelta <= -1.5 && recentStressAvg >= 6.5) {
      alerts.push({
        ruleId: 'MOOD_DROP_WITH_STRESS',
        severity: moodDelta <= -2.5 && recentStressAvg >= 8 ? 'elevated' : 'attention',
        title: 'Lower mood alongside elevated stress compared to your baseline',
        explanation: `Your recent mood average (${recentMoodAvg}/10) is ${Math.abs(moodDelta)} points below your earlier baseline (${baselineMoodAvg}/10) while recent stress averaged ${recentStressAvg}/10.`,
        metrics: {
          recentMoodAvg,
          baselineMoodAvg,
          moodDelta,
          recentStressAvg,
        },
        suggestedAction:
          'You do not have to carry this alone—consider connecting with a mentor or campus counsellor or using "I Need Help Now" if you need immediate support.',
        disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
      });
    }
  } else if (!baselineReady && recentStressAvg >= 7.5 && recentSlice.length >= 2) {
    // Transparent fallback before personal baseline is established
    alerts.push({
      ruleId: 'HIGH_RECENT_STRESS_EARLY_HISTORY',
      severity: 'attention',
      title: 'High self-reported stress in recent check-ins',
      explanation: `Your ${recentSlice.length} recorded check-ins average ${recentStressAvg}/10 stress. A personal baseline will calibrate after 6 or more check-ins.`,
      metrics: {
        recentStressAvg,
        checkInCount: ordered.length,
      },
      suggestedAction:
        'Explore a gentle self-care action plan or connect with campus support whenever you would like someone to talk to.',
      disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
    });
  }

  let overallStatus = 'steady';
  if (alerts.some((a) => a.severity === 'elevated')) {
    overallStatus = 'elevated';
  } else if (alerts.length > 0) {
    overallStatus = 'attention';
  }

  return {
    status: overallStatus,
    baselineReady,
    baseline: baselineReady
      ? {
          checkInCount: baselineSlice.length,
          stressAvg: baselineStressAvg,
          moodAvg: baselineMoodAvg,
        }
      : null,
    recentWindow: {
      checkInCount: recentSlice.length,
      stressAvg: recentStressAvg,
      moodAvg: recentMoodAvg,
    },
    alerts,
    disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
  };
}
