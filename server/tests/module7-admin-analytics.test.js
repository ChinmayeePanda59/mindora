import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { SupportCase } from '../src/models/SupportCase.js';
import { FollowUp } from '../src/models/FollowUp.js';
import { CheckIn } from '../src/models/CheckIn.js';
import {
  applySmallGroupSuppression,
  getCampusAnalytics,
  PRIVACY_SUPPRESSION_THRESHOLD,
} from '../src/services/analyticsService.js';
import { getAdminAnalytics } from '../src/controllers/adminController.js';
import { authorizeRoles } from '../src/middleware/roleMiddleware.js';

function startTestServer() {
  const app = createApp();
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('applySmallGroupSuppression suppresses small groups and applies complementary suppression', () => {
  const input = [
    { category: 'academic_stress', count: 14 },
    { category: 'burnout_fatigue', count: 6 },
    { category: 'interpersonal', count: 2 }, // < 5 -> suppressed
  ];

  const output = applySmallGroupSuppression(input, { keyField: 'category' });
  const academic = output.find((r) => r.category === 'academic_stress');
  const burnout = output.find((r) => r.category === 'burnout_fatigue');
  const interpersonal = output.find((r) => r.category === 'interpersonal');

  assert.equal(academic.count, 14);
  assert.equal(academic.suppressed, false);

  // Small group suppressed
  assert.equal(interpersonal.count, null);
  assert.equal(interpersonal.suppressed, true);
  assert.match(interpersonal.displayLabel, /suppressed for privacy/i);

  // Next smallest visible bucket (burnout=6) is also suppressed to prevent subtraction inference
  assert.equal(burnout.count, null);
  assert.equal(burnout.suppressed, true);
});

test('getCampusAnalytics computes all metrics accurately and never leaks PII or private text', async () => {
  const originalUserCount = User.countDocuments;
  const originalCaseCount = SupportCase.countDocuments;
  const originalCaseAgg = SupportCase.aggregate;
  const originalFollowUpCount = FollowUp.countDocuments;
  const originalFollowUpAgg = FollowUp.aggregate;
  const originalCheckInAgg = CheckIn.aggregate;

  User.countDocuments = async () => 120;
  SupportCase.countDocuments = async () => 2; // < 5 urgent cases -> suppressed!
  FollowUp.countDocuments = async () => 18;

  let aggCall = 0;
  SupportCase.aggregate = async () => {
    aggCall += 1;
    if (aggCall === 1) {
      // Status breakdown
      return [
        { _id: 'open', count: 5 },
        { _id: 'in_review', count: 4 },
        { _id: 'follow_up_scheduled', count: 3 },
        { _id: 'escalated', count: 2 },
        { _id: 'resolved', count: 10 },
      ];
    }
    if (aggCall === 2) {
      // Avg response time: 5.5 hours in ms
      return [{ _id: null, avgResponseMs: 5.5 * 3600 * 1000, respondedCount: 19 }];
    }
    if (aggCall === 3) {
      // By category
      return [
        { _id: 'academic_stress', count: 11 },
        { _id: 'anxiety_overwhelm', count: 7 },
        { _id: 'interpersonal', count: 3 },
        { _id: 'general', count: 3 },
      ];
    }
    if (aggCall === 4) {
      // Monthly trends
      return [
        { _id: '2026-11', count: 9, resolvedCount: 6 },
        { _id: '2026-12', count: 15, resolvedCount: 4 }, // resolvedCount=4 < 5 -> suppressed!
      ];
    }
    // Escalation breakdown (aggCall === 5)
    return [{ _id: null, totalEverEscalated: 7, auto48hEscalations: 2, manualEscalations: 5 }];
  };

  let checkInAggCall = 0;
  CheckIn.aggregate = async () => {
    checkInAggCall += 1;
    if (checkInAggCall === 1) {
      return [{ _id: null, participatingStudents: 36, totalCheckIns: 140 }];
    }
    return [
      { _id: '2026-11', avgMood: 7.2, avgStress: 4.5, checkInCount: 60, studentCount: 20 },
      { _id: '2026-12', avgMood: 5.9, avgStress: 6.4, checkInCount: 8, studentCount: 3 }, // < 5 students -> suppressed!
    ];
  };

  FollowUp.aggregate = async () => [
    { _id: null, casesWithFollowUps: 12, resolvedWithFollowUps: 9 },
  ];

  try {
    const analytics = await getCampusAnalytics({ months: 6 });

    assert.equal(analytics.overview.totalRegisteredStudents, 120);
    assert.equal(analytics.overview.totalSupportCases, 24);
    assert.equal(analytics.overview.pendingCases, 5);
    assert.equal(analytics.overview.inProgressCases, 9);
    assert.equal(analytics.overview.resolvedCases, 10);
    assert.equal(analytics.overview.escalatedCases, 2);
    assert.equal(analytics.overview.urgentCases, null);
    assert.equal(analytics.overview.urgentCasesSuppressed, true);

    assert.equal(analytics.checkInParticipation.participatingStudents, 36);
    assert.equal(analytics.checkInParticipation.participationRatePercent, 30);
    assert.equal(analytics.checkInParticipation.suppressed, false);

    assert.equal(analytics.escalationStatistics.totalEverEscalated, 7);
    const autoEsc = analytics.escalationStatistics.breakdown.find((b) => b.type === 'auto_48h');
    assert.equal(autoEsc.suppressed, true);

    const decWellbeing = analytics.aggregateWellbeingTrends.find((m) => m.month === '2026-12');
    assert.equal(decWellbeing.suppressed, true);
    assert.equal(decWellbeing.avgMood, null);

    assert.equal(analytics.responseMetrics.averageFirstResponseTimeHours, 5.5);
    assert.equal(analytics.responseMetrics.respondedCaseCount, 19);

    assert.equal(analytics.followUpMetrics.totalFollowUps, 18);
    assert.equal(analytics.followUpMetrics.casesWithFollowUps, 12);
    assert.equal(analytics.followUpMetrics.followUpCompletionRatePercent, 75);

    const interpersonal = analytics.casesByConcernCategory.find(
      (c) => c.category === 'interpersonal'
    );
    assert.equal(interpersonal.suppressed, true);
    assert.equal(interpersonal.count, null);

    const decTrend = analytics.monthlySupportTrends.find((m) => m.month === '2026-12');
    assert.equal(decTrend.totalCases, 15);
    assert.equal(decTrend.resolvedCases, null);

    // Privacy check: ensure no PII fields exist anywhere in serialized JSON
    const serialized = JSON.stringify(analytics);
    for (const forbiddenKey of ['studentId', 'reflectionNote', 'passwordHash', 'email']) {
      assert.equal(serialized.includes(forbiddenKey), false);
    }
    assert.equal(analytics.privacy.suppressionThreshold, PRIVACY_SUPPRESSION_THRESHOLD);
  } finally {
    User.countDocuments = originalUserCount;
    SupportCase.countDocuments = originalCaseCount;
    SupportCase.aggregate = originalCaseAgg;
    FollowUp.countDocuments = originalFollowUpCount;
    FollowUp.aggregate = originalFollowUpAgg;
    CheckIn.aggregate = originalCheckInAgg;
  }
});

test('Admin analytics RBAC blocks non-admin roles and /api/admin/analytics handles unconfigured DB cleanly', async () => {
  const adminGuard = authorizeRoles('admin');
  for (const role of ['student', 'mentor', 'counsellor']) {
    let statusCode = 200;
    let body = null;
    adminGuard(
      { user: { id: 'u1', role } },
      {
        status(code) {
          statusCode = code;
          return this;
        },
        json(payload) {
          body = payload;
          return this;
        },
      },
      () => {}
    );
    assert.equal(statusCode, 403);
    assert.equal(body.error, 'FORBIDDEN');
  }

  const { server, baseUrl } = await startTestServer();
  try {
    const token = jwt.sign({ sub: 'admin_1', role: 'admin' }, env.jwtSecret);
    const res = await fetch(`${baseUrl}/api/admin/analytics`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 503);
    const data = await res.json();
    assert.equal(data.error, 'DATABASE_UNAVAILABLE');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('getAdminAnalytics controller returns 200 with analytics payload', async () => {
  const originalUserCount = User.countDocuments;
  const originalCaseCount = SupportCase.countDocuments;
  const originalCaseAgg = SupportCase.aggregate;
  const originalFollowUpCount = FollowUp.countDocuments;
  const originalFollowUpAgg = FollowUp.aggregate;
  const originalCheckInAgg = CheckIn.aggregate;

  User.countDocuments = async () => 0;
  SupportCase.countDocuments = async () => 0;
  SupportCase.aggregate = async () => [];
  FollowUp.countDocuments = async () => 0;
  FollowUp.aggregate = async () => [];
  CheckIn.aggregate = async () => [];

  try {
    let statusCode = 0;
    let body = null;
    await getAdminAnalytics(
      { user: { id: 'adm_1', role: 'admin' }, query: { months: '3' } },
      {
        status(code) {
          statusCode = code;
          return this;
        },
        json(payload) {
          body = payload;
          return this;
        },
      },
      () => {}
    );
    assert.equal(statusCode, 200);
    assert.equal(body.analytics.overview.totalSupportCases, 0);
    assert.equal(body.analytics.responseMetrics.averageFirstResponseTimeHours, null);
  } finally {
    User.countDocuments = originalUserCount;
    SupportCase.countDocuments = originalCaseCount;
    SupportCase.aggregate = originalCaseAgg;
    FollowUp.countDocuments = originalFollowUpCount;
    FollowUp.aggregate = originalFollowUpAgg;
    CheckIn.aggregate = originalCheckInAgg;
  }
});
