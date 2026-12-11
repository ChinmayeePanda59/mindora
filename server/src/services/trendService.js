function round1(value) {
  return Math.round(value * 10) / 10;
}

function avgOf(items, getter) {
  const nums = items.map(getter).filter((v) => typeof v === 'number' && !Number.isNaN(v));
  if (nums.length === 0) return null;
  return round1(nums.reduce((sum, n) => sum + n, 0) / nums.length);
}

function computeStreakDays(sortedDescDates) {
  if (sortedDescDates.length === 0) return 0;
  const uniqueDates = [...new Set(sortedDescDates)].sort((a, b) => (a > b ? -1 : 1));
  let streak = 1;
  for (let i = 1; i < uniqueDates.length; i += 1) {
    const prev = new Date(`${uniqueDates[i - 1]}T00:00:00Z`);
    const curr = new Date(`${uniqueDates[i]}T00:00:00Z`);
    const diffDays = Math.round((prev - curr) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export function computePersonalTrends(checkIns, { days = 30 } = {}) {
  const chronological = [...checkIns].sort((a, b) => {
    if (a.checkInDate !== b.checkInDate) {
      return a.checkInDate < b.checkInDate ? -1 : 1;
    }
    return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
  });

  if (chronological.length === 0) {
    return {
      totalCheckIns: 0,
      windowDays: days,
      averages: {
        mood: null,
        stress: null,
        sleepHours: null,
        energyLevel: null,
      },
      recentVsPrevious: {
        recentCount: 0,
        previousCount: 0,
        moodDelta: null,
        stressDelta: null,
        trendDirection: 'insufficient_data',
      },
      categoryCounts: {},
      streakDays: 0,
      series: [],
    };
  }

  const averages = {
    mood: avgOf(chronological, (c) => c.moodScore),
    stress: avgOf(chronological, (c) => c.stressScore),
    sleepHours: avgOf(chronological, (c) => c.sleepHours),
    energyLevel: avgOf(chronological, (c) => c.energyLevel),
  };

  // Compare latest slice (up to 7 entries) against preceding slice for personal trend direction
  let recentVsPrevious = {
    recentCount: chronological.length,
    previousCount: 0,
    moodDelta: null,
    stressDelta: null,
    trendDirection: 'insufficient_data',
  };

  if (chronological.length >= 4) {
    const splitSize = Math.min(7, Math.floor(chronological.length / 2));
    const recentSlice = chronological.slice(-splitSize);
    const previousSlice = chronological.slice(0, chronological.length - splitSize);

    const recentMood = avgOf(recentSlice, (c) => c.moodScore);
    const prevMood = avgOf(previousSlice, (c) => c.moodScore);
    const recentStress = avgOf(recentSlice, (c) => c.stressScore);
    const prevStress = avgOf(previousSlice, (c) => c.stressScore);

    const moodDelta = round1(recentMood - prevMood);
    const stressDelta = round1(recentStress - prevStress);

    let trendDirection = 'stable';
    if (stressDelta >= 1.0 || moodDelta <= -1.0) {
      trendDirection = 'worsening';
    } else if (stressDelta <= -1.0 || moodDelta >= 1.0) {
      trendDirection = 'improving';
    }

    recentVsPrevious = {
      recentCount: recentSlice.length,
      previousCount: previousSlice.length,
      moodDelta,
      stressDelta,
      trendDirection,
    };
  }

  const categoryCounts = {};
  for (const item of chronological) {
    const cat = item.concernCategory || 'none';
    if (cat !== 'none') {
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    }
  }

  const series = chronological.map((item) => ({
    id: item._id?.toString?.() || item.id,
    date: item.checkInDate,
    moodScore: item.moodScore,
    stressScore: item.stressScore,
    sleepHours: item.sleepHours ?? null,
    energyLevel: item.energyLevel ?? null,
    concernCategory: item.concernCategory || 'none',
  }));

  return {
    totalCheckIns: chronological.length,
    windowDays: days,
    averages,
    recentVsPrevious,
    categoryCounts,
    streakDays: computeStreakDays(chronological.map((c) => c.checkInDate)),
    series,
  };
}
