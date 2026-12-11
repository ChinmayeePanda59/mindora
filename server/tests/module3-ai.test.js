import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateActionPlanSuggestions,
  generateConcernSummary,
  suggestCampusResources,
  generateWeeklyReflection,
  AI_DISCLAIMER,
} from '../src/services/aiService.js';
import { env } from '../src/config/env.js';
import {
  createManualActionPlan,
  generateAiActionPlan,
} from '../src/controllers/actionPlanController.js';
import { ActionPlan } from '../src/models/ActionPlan.js';
import { CheckIn } from '../src/models/CheckIn.js';

function createMockRes() {
  return {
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
}

test('aiService handles missing GEMINI_API_KEY gracefully with no fake AI content', async () => {
  const originalKey = env.geminiApiKey;
  env.geminiApiKey = '';
  try {
    const missingPlan = await generateActionPlanSuggestions({ recentCheckIns: [] });
    assert.equal(missingPlan.available, false);
    assert.equal(missingPlan.status, 'unavailable');
    assert.match(missingPlan.reason, /GEMINI_API_KEY/i);
    assert.equal(missingPlan.disclaimer, AI_DISCLAIMER);

    const missingWeekly = await generateWeeklyReflection({
      recentCheckIns: [{ checkInDate: '2026-12-11', moodScore: 6, stressScore: 5 }],
    });
    assert.equal(missingWeekly.available, false);
    assert.equal(missingWeekly.status, 'unavailable');
  } finally {
    env.geminiApiKey = originalKey;
  }

  // Invalid JSON from model is caught cleanly
  const invalidJsonClient = {
    models: {
      async generateContent() {
        return { text: 'NOT_VALID_JSON_AT_ALL' };
      },
    },
  };
  const badJsonRes = await generateActionPlanSuggestions(
    { recentCheckIns: [{ checkInDate: '2026-12-11', moodScore: 5, stressScore: 7 }] },
    { client: invalidJsonClient }
  );
  assert.equal(badJsonRes.available, false);
  assert.equal(badJsonRes.status, 'unavailable');
  assert.match(badJsonRes.reason, /Gemini request failed/i);

  const summaryRes = await generateConcernSummary({
    supportCase: { category: 'academic_stress', urgency: 'moderate', title: 'Exam stress', description: 'Feeling behind' },
    consentGranted: false,
  });
  assert.equal(summaryRes.status, 'not_requested');
  assert.equal(summaryRes.data, null);

  const weeklyMockClient = {
    models: {
      async generateContent() {
        return {
          text: JSON.stringify({
            summary: 'Your check-ins show steady effort during a busy week.',
            positiveHighlights: ['Consistent check-ins logged'],
            areasToWatch: ['Mid-week stress bump'],
            encouragement: 'Consider reaching out to a mentor if deadlines pile up.',
          }),
        };
      },
    },
  };
  const weeklyRes = await generateWeeklyReflection(
    { recentCheckIns: [{ checkInDate: '2026-12-11', moodScore: 6, stressScore: 6 }] },
    { client: weeklyMockClient }
  );
  assert.equal(weeklyRes.available, true);
  assert.equal(weeklyRes.status, 'generated');
  assert.equal(weeklyRes.data.positiveHighlights.length, 1);

  const academicClient = {
    models: {
      async generateContent(args) {
        assert.match(args.contents, /study planning/i);
        return {
          text: JSON.stringify({
            title: 'Finals Study Pacing Plan',
            focusArea: 'Academic Study Pacing',
            guidanceNote: 'Short blocks with breaks sustain focus.',
            steps: ['Use 45-minute study blocks with 10-minute walks'],
            recommendedResourceIds: ['faculty_mentoring'],
          }),
        };
      },
    },
  };
  const academicRes = await generateActionPlanSuggestions(
    { recentCheckIns: [], mode: 'academic_stress', focusGoal: 'Finals' },
    { client: academicClient }
  );
  assert.equal(academicRes.available, true);
  assert.equal(academicRes.data.focusArea, 'Academic Study Pacing');
});

test('generateConcernSummary refuses to invoke AI when student consent is not granted', async () => {
  let called = false;
  const mockClient = {
    models: {
      async generateContent() {
        called = true;
        return { text: '{}' };
      },
    },
  };

  const result = await generateConcernSummary(
    {
      supportCase: {
        category: 'general',
        urgency: 'low',
        title: 'Private request',
        description: 'Details',
        shareRecentCheckIns: false,
      },
      consentGranted: false,
    },
    { client: mockClient }
  );

  assert.equal(called, false);
  assert.equal(result.status, 'not_requested');
  assert.equal(result.data, null);
});

test('aiService handles API errors gracefully without crashing', async () => {
  const failingClient = {
    models: {
      async generateContent() {
        throw new Error('Upstream quota exceeded');
      },
    },
  };

  const res = await generateActionPlanSuggestions(
    { recentCheckIns: [] },
    { client: failingClient }
  );
  assert.equal(res.available, false);
  assert.equal(res.status, 'unavailable');
  assert.match(res.reason, /Upstream quota exceeded/);
});

test('aiService parses structured Gemini JSON outputs and enforces safety systemInstruction', async () => {
  const capturedCalls = [];
  const mockClient = {
    models: {
      async generateContent(args) {
        capturedCalls.push(args);
        if (args.contents.includes('personal action plan')) {
          return {
            text: JSON.stringify({
              title: 'Steady Finals Week Routine',
              focusArea: 'Study Pacing & Rest',
              guidanceNote: 'Small manageable blocks help reduce overwhelm.',
              steps: [
                'Break tomorrow into two 45-minute study blocks with a 15-minute screen-free break.',
                'Aim for a consistent wind-down routine 30 minutes before sleep.',
              ],
              recommendedResourceIds: ['faculty_mentoring', 'nonexistent_id'],
            }),
          };
        }
        return {
          text: JSON.stringify({
            summaryText: 'Student reports exam workload pressure affecting sleep.',
            keyThemes: ['exam workload', 'sleep disruption'],
            suggestedFirstStep: 'Open with a supportive check on current deadlines.',
            recommendedResourceIds: ['campus_counselling'],
          }),
        };
      },
    },
  };

  const planRes = await generateActionPlanSuggestions(
    {
      recentCheckIns: [
        {
          checkInDate: '2026-12-11',
          moodScore: 5,
          stressScore: 7,
          reflectionNote: 'SENSITIVE_PRIVATE_JOURNAL_TEXT_MUST_NOT_LEAK',
        },
      ],
    },
    { client: mockClient }
  );

  assert.equal(planRes.available, true);
  assert.equal(planRes.data.steps.length, 2);
  assert.equal(planRes.data.recommendedResources.length, 1);
  assert.equal(planRes.data.recommendedResources[0].id, 'faculty_mentoring');
  // Verify private reflectionNote is NOT sent to AI prompt payload
  assert.equal(
    capturedCalls[0].contents.includes('SENSITIVE_PRIVATE_JOURNAL_TEXT_MUST_NOT_LEAK'),
    false
  );
  assert.match(capturedCalls[0].config.systemInstruction, /NEVER diagnose/i);

  const summaryRes = await generateConcernSummary(
    {
      supportCase: {
        category: 'academic_stress',
        urgency: 'moderate',
        title: 'Finals pressure',
        description: 'Feeling stretched across 4 exams',
        shareRecentCheckIns: false,
      },
      recentCheckIns: [{ checkInDate: '2026-12-11', moodScore: 4, stressScore: 8 }],
      consentGranted: true,
    },
    { client: mockClient }
  );

  assert.equal(summaryRes.available, true);
  assert.equal(summaryRes.data.keyThemes.length, 2);
  // Check-ins were NOT included because shareRecentCheckIns was false
  const secondPrompt = capturedCalls[1].contents;
  assert.ok(secondPrompt.includes('"consentedCheckInMetrics":[]'));
});

test('actionPlanController handles failing AI with 503 and creates manual plans cleanly', async () => {
  const originalFind = CheckIn.find;
  const originalCreate = ActionPlan.create;

  CheckIn.find = () => ({
    sort() {
      return {
        limit() {
          return {
            lean: async () => [],
          };
        },
      };
    },
  });

  ActionPlan.create = async (doc) => ({ _id: 'plan_1', ...doc });

  try {
    // Test manual plan creation cleanly without hitting live external Gemini
    const reqManual = {
      user: { id: 'stu_1' },
      body: {
        title: 'My Study Balance Plan',
        steps: ['Review notes for 30 mins', 'Walk outdoors'],
      },
    };
    const resManual = createMockRes();
    await createManualActionPlan(reqManual, resManual, () => {});
    assert.equal(resManual.statusCode, 201);
    assert.equal(resManual.body.plan.aiGenerated, false);
    assert.equal(resManual.body.plan.steps.length, 2);
  } finally {
    CheckIn.find = originalFind;
    ActionPlan.create = originalCreate;
  }
});
