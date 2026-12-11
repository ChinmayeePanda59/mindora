import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCategory,
  CASE_STATUS_META,
  URGENCY_META,
  APPOINTMENT_STATUS_META,
  CONCERN_CATEGORY_OPTIONS,
} from '../src/utils/formatters.js';
import { wellbeingApi } from '../src/api/wellbeingApi.js';
import { supportApi } from '../src/api/supportApi.js';
import { adminApi } from '../src/api/adminApi.js';

test('formatters cover all case, urgency, appointment statuses, and category formatting', () => {
  assert.equal(formatCategory('academic_stress'), 'Academic Stress');
  assert.equal(formatCategory('none'), 'None');

  for (const key of ['open', 'in_review', 'follow_up_scheduled', 'escalated', 'resolved']) {
    assert.ok(CASE_STATUS_META[key]?.label);
  }
  for (const key of ['low', 'moderate', 'high', 'critical']) {
    assert.ok(URGENCY_META[key]?.label);
  }
  for (const key of ['requested', 'scheduled', 'confirmed', 'rescheduled', 'completed', 'cancelled']) {
    assert.ok(APPOINTMENT_STATUS_META[key]?.label);
  }
  assert.ok(CONCERN_CATEGORY_OPTIONS.length >= 6);
});

test('API client modules expose all required dashboard endpoint methods', () => {
  for (const fn of [
    'submitCheckIn',
    'getCheckIns',
    'getTrends',
    'getAlerts',
    'getActionPlans',
    'createActionPlan',
    'generateAiActionPlan',
    'toggleActionStep',
    'addActionStep',
    'getResources',
  ]) {
    assert.equal(typeof wellbeingApi[fn], 'function');
  }

  for (const fn of [
    'createCase',
    'listCases',
    'getCase',
    'updateCaseStatus',
    'listFollowUps',
    'addFollowUp',
    'submitFeedback',
    'escalateOverdue',
    'getStaffOptions',
    'createAppointment',
    'listAppointments',
    'updateAppointment',
  ]) {
    assert.equal(typeof supportApi[fn], 'function');
  }

  assert.equal(typeof adminApi.getAnalytics, 'function');
});
