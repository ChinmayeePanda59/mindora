import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateEarlyWarnings } from '../src/services/earlyWarningService.js';
import { getMyEarlyWarnings } from '../src/controllers/checkinController.js';
import { CheckIn } from '../src/models/CheckIn.js';

test('evaluateEarlyWarnings returns no_data for empty check-in list', () => {
  const result = evaluateEarlyWarnings([]);
  assert.equal(result.status, 'no_data');
  assert.equal(result.alerts.length, 0);
  assert.match(result.disclaimer, /not a medical or mental health diagnosis/i);
});

test('evaluateEarlyWarnings detects repeated stress increases and baseline elevation without diagnostic labels', () => {
  const checkIns = [
    { checkInDate: '2026-12-01', moodScore: 8, stressScore: 3 },
    { checkInDate: '2026-12-02', moodScore: 8, stressScore: 3 },
    { checkInDate: '2026-12-03', moodScore: 7, stressScore: 4 },
    { checkInDate: '2026-12-04', moodScore: 6, stressScore: 5 },
    { checkInDate: '2026-12-05', moodScore: 5, stressScore: 7 },
    { checkInDate: '2026-12-06', moodScore: 4, stressScore: 9 },
  ];

  const result = evaluateEarlyWarnings(checkIns);
  assert.equal(result.baselineReady, true);
  assert.equal(result.status, 'elevated');
  assert.ok(result.alerts.some((a) => a.ruleId === 'CONSECUTIVE_STRESS_RISE'));
  assert.ok(result.alerts.some((a) => a.ruleId === 'STRESS_ABOVE_BASELINE'));
  assert.ok(result.alerts.some((a) => a.ruleId === 'MOOD_DROP_WITH_STRESS'));

  // Ensure explainability and zero diagnostic terminology
  for (const alert of result.alerts) {
    assert.ok(alert.explanation.length > 20);
    assert.doesNotMatch(alert.title, /diagnos|disorder|depression|clinical/i);
    assert.doesNotMatch(alert.explanation, /diagnos|disorder|depression/i);
  }
});

test('evaluateEarlyWarnings stays steady when check-ins are consistent with baseline', () => {
  const checkIns = [
    { checkInDate: '2026-12-01', moodScore: 7, stressScore: 4 },
    { checkInDate: '2026-12-02', moodScore: 7, stressScore: 5 },
    { checkInDate: '2026-12-03', moodScore: 8, stressScore: 4 },
    { checkInDate: '2026-12-04', moodScore: 7, stressScore: 4 },
    { checkInDate: '2026-12-05', moodScore: 7, stressScore: 5 },
    { checkInDate: '2026-12-06', moodScore: 8, stressScore: 4 },
  ];

  const result = evaluateEarlyWarnings(checkIns);
  assert.equal(result.status, 'steady');
  assert.equal(result.alerts.length, 0);
});

test('getMyEarlyWarnings scopes query to studentId and returns explainable alerts', async () => {
  const originalFind = CheckIn.find;
  let capturedQuery = null;

  CheckIn.find = (query) => {
    capturedQuery = query;
    return {
      sort() {
        return {
          lean: async () => [
            { checkInDate: '2026-12-08', moodScore: 7, stressScore: 3 },
            { checkInDate: '2026-12-09', moodScore: 7, stressScore: 3 },
            { checkInDate: '2026-12-10', moodScore: 7, stressScore: 4 },
            { checkInDate: '2026-12-11', moodScore: 5, stressScore: 6 },
            { checkInDate: '2026-12-12', moodScore: 4, stressScore: 8 },
            { checkInDate: '2026-12-13', moodScore: 4, stressScore: 9 },
          ],
        };
      },
    };
  };

  try {
    const req = { user: { id: 'student_ew_42' } };
    const res = {
      statusCode: 200,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };

    await getMyEarlyWarnings(req, res, () => {});
    assert.equal(capturedQuery.studentId, 'student_ew_42');
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.earlyWarning.status, 'elevated');
    assert.ok(res.body.earlyWarning.alerts.length >= 1);
  } finally {
    CheckIn.find = originalFind;
  }
});
