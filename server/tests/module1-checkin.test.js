import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { CheckIn } from '../src/models/CheckIn.js';
import { computePersonalTrends } from '../src/services/trendService.js';
import {
  createCheckIn,
  getMyCheckIns,
  getMyTrends,
} from '../src/controllers/checkinController.js';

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

test('computePersonalTrends returns empty summary when no check-ins exist', () => {
  const trends = computePersonalTrends([], { days: 30 });
  assert.equal(trends.totalCheckIns, 0);
  assert.equal(trends.averages.mood, null);
  assert.equal(trends.averages.stress, null);
  assert.equal(trends.streakDays, 0);
  assert.equal(trends.recentVsPrevious.trendDirection, 'insufficient_data');
});

test('computePersonalTrends calculates averages, streak, category counts, and worsening trend', () => {
  const sample = [
    { checkInDate: '2026-12-01', moodScore: 8, stressScore: 3, concernCategory: 'none' },
    { checkInDate: '2026-12-02', moodScore: 7, stressScore: 4, concernCategory: 'academic_stress' },
    { checkInDate: '2026-12-03', moodScore: 6, stressScore: 6, concernCategory: 'academic_stress' },
    { checkInDate: '2026-12-04', moodScore: 5, stressScore: 7, concernCategory: 'burnout_fatigue' },
    { checkInDate: '2026-12-05', moodScore: 4, stressScore: 8, concernCategory: 'academic_stress' },
    { checkInDate: '2026-12-06', moodScore: 4, stressScore: 9, concernCategory: 'anxiety_overwhelm' },
  ];

  const trends = computePersonalTrends(sample, { days: 30 });
  assert.equal(trends.totalCheckIns, 6);
  assert.equal(trends.averages.mood, 5.7);
  assert.equal(trends.averages.stress, 6.2);
  assert.equal(trends.streakDays, 6);
  assert.equal(trends.categoryCounts.academic_stress, 3);
  assert.equal(trends.categoryCounts.burnout_fatigue, 1);
  assert.equal(trends.recentVsPrevious.trendDirection, 'worsening');
  assert.ok(trends.recentVsPrevious.stressDelta > 0);
  assert.ok(trends.recentVsPrevious.moodDelta < 0);
  assert.equal(trends.series.length, 6);
});

test('CheckIn schema validates concernCategory enum', () => {
  const studentId = new mongoose.Types.ObjectId();
  const valid = new CheckIn({
    studentId,
    moodScore: 6,
    stressScore: 5,
    concernCategory: 'academic_stress',
    checkInDate: '2026-12-11',
  });
  assert.equal(valid.validateSync(), undefined);

  const invalid = new CheckIn({
    studentId,
    moodScore: 6,
    stressScore: 5,
    concernCategory: 'clinical_diagnosis_xyz',
    checkInDate: '2026-12-11',
  });
  assert.ok(invalid.validateSync()?.errors?.concernCategory);
});

test('createCheckIn validates payload and binds studentId to authenticated user', async () => {
  const originalCreate = CheckIn.create;
  let capturedDoc = null;
  CheckIn.create = async (doc) => {
    capturedDoc = doc;
    return { _id: 'chk_1', ...doc };
  };

  try {
    const req = {
      user: { id: 'student_123', role: 'student' },
      body: {
        moodScore: 6,
        stressScore: 7,
        concernCategory: 'academic_stress',
        reflectionNote: 'Preparing for finals',
        tags: ['exams', 'tired'],
        checkInDate: '2026-12-11',
      },
    };
    const res = createMockRes();
    let passedErr = null;
    await createCheckIn(req, res, (err) => {
      passedErr = err;
    });

    assert.equal(passedErr, null);
    assert.equal(res.statusCode, 201);
    assert.equal(capturedDoc.studentId, 'student_123');
    assert.equal(capturedDoc.concernCategory, 'academic_stress');
    assert.equal(capturedDoc.reflectionNote, 'Preparing for finals');

    // Invalid score triggers AppError(400)
    const badReq = {
      user: { id: 'student_123', role: 'student' },
      body: { moodScore: 12, stressScore: 5 },
    };
    const badRes = createMockRes();
    let badErr = null;
    await createCheckIn(badReq, badRes, (err) => {
      badErr = err;
    });
    assert.equal(badErr.statusCode, 400);
    assert.equal(badErr.code, 'INVALID_SCORE');
  } finally {
    CheckIn.create = originalCreate;
  }
});

test('getMyCheckIns and getMyTrends strictly scope queries to req.user.id', async () => {
  const originalFind = CheckIn.find;
  const capturedQueries = [];
  const sampleRecords = [
    { _id: '1', checkInDate: '2026-12-10', moodScore: 7, stressScore: 4, concernCategory: 'none' },
    { _id: '2', checkInDate: '2026-12-11', moodScore: 6, stressScore: 5, concernCategory: 'academic_stress' },
  ];

  CheckIn.find = (query) => {
    capturedQueries.push(query);
    return {
      sort() {
        return {
          limit() {
            return {
              lean: async () => sampleRecords,
            };
          },
          lean: async () => sampleRecords,
        };
      },
    };
  };

  try {
    const req = { user: { id: 'student_owned_99' }, query: { days: '14' } };
    const resList = createMockRes();
    await getMyCheckIns(req, resList, () => {});
    assert.equal(resList.statusCode, 200);
    assert.equal(resList.body.count, 2);
    assert.equal(capturedQueries[0].studentId, 'student_owned_99');

    const resTrends = createMockRes();
    await getMyTrends(req, resTrends, () => {});
    assert.equal(resTrends.statusCode, 200);
    assert.equal(resTrends.body.trends.totalCheckIns, 2);
    assert.equal(capturedQueries[1].studentId, 'student_owned_99');
  } finally {
    CheckIn.find = originalFind;
  }
});

test('/api/checkins endpoint handles unconfigured DB cleanly', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/checkins`);
    assert.equal(res.status, 503);
    const data = await res.json();
    assert.equal(data.error, 'DATABASE_UNAVAILABLE');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
