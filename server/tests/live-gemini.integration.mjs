import test from 'node:test';
import assert from 'node:assert/strict';
import { GoogleGenAI } from '@google/genai';
import { env } from '../src/config/env.js';
import {
  isGeminiConfigured,
  generateActionPlanSuggestions,
  generateWeeklyReflection,
  generateConcernSummary,
  suggestCampusResources,
} from '../src/services/aiService.js';

test('Live Gemini API Integration: action plan, academic stress, weekly reflection, summary, resources & invalid key', async (t) => {
  if (!isGeminiConfigured()) {
    t.skip('GEMINI_API_KEY not configured; skipping live Gemini tests.');
    return;
  }

  const sampleCheckIns = [
    { checkInDate: '2026-12-08', moodScore: 7, stressScore: 4, sleepHours: 7.5, concernCategory: 'none', tags: ['focused'] },
    { checkInDate: '2026-12-09', moodScore: 6, stressScore: 6, sleepHours: 6.5, concernCategory: 'academic_stress', tags: ['midterms'] },
    { checkInDate: '2026-12-10', moodScore: 5, stressScore: 7, sleepHours: 6, concernCategory: 'academic_stress', tags: ['deadlines'] },
  ];

  // 1. General Action Plan
  const planRes = await generateActionPlanSuggestions({
    recentCheckIns: sampleCheckIns,
    focusGoal: 'Balance coursework and rest',
    mode: 'general',
  });
  assert.equal(planRes.available, true, planRes.reason);
  assert.equal(planRes.status, 'generated');
  assert.ok(planRes.data.steps.length >= 2);
  assert.match(planRes.disclaimer, /not provide a medical or mental health diagnosis/i);

  // 2. Academic Stress Support Mode
  const academicRes = await generateActionPlanSuggestions({
    recentCheckIns: sampleCheckIns,
    focusGoal: 'Prepare for 3 upcoming final exams',
    mode: 'academic_stress',
  });
  assert.equal(academicRes.available, true, academicRes.reason);
  assert.ok(academicRes.data.steps.length >= 2);

  // 3. Weekly Wellbeing Reflection
  const weeklyRes = await generateWeeklyReflection({
    recentCheckIns: sampleCheckIns,
    trends: { averages: { mood: 6, stress: 5.7 }, recentVsPrevious: { trendDirection: 'worsening' } },
    earlyWarning: { status: 'attention' },
  });
  assert.equal(weeklyRes.available, true, weeklyRes.reason);
  assert.equal(weeklyRes.status, 'generated');
  assert.ok(weeklyRes.data.summary.length > 20);
  assert.doesNotMatch(weeklyRes.data.summary, /diagnosed with|clinically depressed/i);

  // 4. Consented Staff Concern Summary
  const summaryRes = await generateConcernSummary({
    supportCase: {
      category: 'academic_stress',
      urgency: 'moderate',
      title: 'Overwhelmed by overlapping project deadlines',
      description: 'I have three deadlines next week and feel behind on reading.',
      shareRecentCheckIns: true,
    },
    recentCheckIns: sampleCheckIns,
    consentGranted: true,
  });
  assert.equal(summaryRes.available, true, summaryRes.reason);
  assert.ok(summaryRes.data.summaryText.length > 10);
  assert.ok(Array.isArray(summaryRes.data.keyThemes));

  // 5. Resource Matching
  const resourceRes = await suggestCampusResources({
    category: 'academic_stress',
    concernContext: 'Need help pacing exam prep and managing deadlines',
  });
  assert.equal(resourceRes.available, true, resourceRes.reason);
  assert.ok(resourceRes.directory.length >= 4);
  assert.ok(resourceRes.aiRecommendations.length >= 1);

  // 6. Invalid API key handled gracefully without exposing keys
  const badClient = new GoogleGenAI({ apiKey: 'AIzaInvalidDummyKeyForErrorTest12345' });
  const badRes = await generateActionPlanSuggestions(
    { recentCheckIns: sampleCheckIns },
    { client: badClient, model: env.geminiModel }
  );
  assert.equal(badRes.available, false);
  assert.equal(badRes.status, 'unavailable');
  assert.equal(badRes.reason.includes(env.geminiApiKey), false);
});
