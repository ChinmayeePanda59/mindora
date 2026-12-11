import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { authorizeRoles } from '../src/middleware/roleMiddleware.js';
import { authenticate } from '../src/middleware/authMiddleware.js';
import { User } from '../src/models/User.js';
import { CheckIn } from '../src/models/CheckIn.js';
import { ActionPlan } from '../src/models/ActionPlan.js';
import { SupportCase } from '../src/models/SupportCase.js';
import { FollowUp } from '../src/models/FollowUp.js';
import { Appointment } from '../src/models/Appointment.js';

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

test('GET /api/health reports graceful unconfigured DB and Gemini states', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.service, 'MINDORA API');
    assert.equal(data.status, 'ok');
    assert.equal(typeof data.database.configured, 'boolean');
    assert.equal(typeof data.database.connected, 'boolean');
    assert.equal(data.ai.provider, 'google-genai');
    assert.equal(typeof data.ai.configured, 'boolean');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('POST /api/auth/login returns 503 gracefully when DB is not connected', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student@campus.edu', password: 'password123' }),
    });
    assert.equal(res.status, 503);
    const data = await res.json();
    assert.equal(data.error, 'DATABASE_UNAVAILABLE');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('authenticate middleware rejects missing or invalid Bearer tokens', async () => {
  const reqMissing = { headers: {} };
  const resMissing = createMockRes();
  let called = false;
  await authenticate(reqMissing, resMissing, () => {
    called = true;
  });
  assert.equal(called, false);
  assert.equal(resMissing.statusCode, 401);
  assert.equal(resMissing.body.error, 'UNAUTHORIZED');

  const reqInvalid = { headers: { authorization: 'Bearer invalid.jwt.token' } };
  const resInvalid = createMockRes();
  await authenticate(reqInvalid, resInvalid, () => {
    called = true;
  });
  assert.equal(called, false);
  assert.equal(resInvalid.statusCode, 401);
  assert.equal(resInvalid.body.error, 'INVALID_TOKEN');
});

test('authorizeRoles middleware enforces strict RBAC', () => {
  const studentOnly = authorizeRoles('student');

  const resUnauth = createMockRes();
  let nextCalled = false;
  studentOnly({}, resUnauth, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(resUnauth.statusCode, 401);

  const resForbidden = createMockRes();
  studentOnly({ user: { role: 'mentor' } }, resForbidden, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(resForbidden.statusCode, 403);
  assert.equal(resForbidden.body.error, 'FORBIDDEN');

  const resAllowed = createMockRes();
  studentOnly({ user: { role: 'student' } }, resAllowed, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test('User model validates roles and toSafeJSON strips passwordHash', () => {
  const user = new User({
    name: 'Aarav Sharma',
    email: 'AARAV@Campus.edu',
    passwordHash: 'hashed-secret',
    role: 'student',
    department: 'Computer Science',
  });
  const err = user.validateSync();
  assert.equal(err, undefined);
  const safe = user.toSafeJSON();
  assert.equal(safe.email, 'aarav@campus.edu');
  assert.equal('passwordHash' in safe, false);

  const badRoleUser = new User({
    name: 'Bad Role',
    email: 'bad@campus.edu',
    passwordHash: 'hash',
    role: 'superuser',
  });
  assert.ok(badRoleUser.validateSync()?.errors?.role);
});

test('CheckIn, ActionPlan, SupportCase, FollowUp, and Appointment schemas validate constraints', () => {
  const validId = new mongoose.Types.ObjectId();

  const checkIn = new CheckIn({
    studentId: validId,
    moodScore: 7,
    stressScore: 4,
    sleepHours: 7.5,
    energyLevel: 6,
    tags: ['focused', 'exams'],
    checkInDate: '2026-12-11',
  });
  assert.equal(checkIn.validateSync(), undefined);

  const invalidCheckIn = new CheckIn({
    studentId: validId,
    moodScore: 15,
    stressScore: 0,
    checkInDate: '11-12-2026',
  });
  const checkInErr = invalidCheckIn.validateSync();
  assert.ok(checkInErr.errors.moodScore);
  assert.ok(checkInErr.errors.stressScore);
  assert.ok(checkInErr.errors.checkInDate);

  const plan = new ActionPlan({
    studentId: validId,
    title: 'Exam Week Grounding Plan',
    steps: [{ text: 'Take a 15-minute walk after study blocks', source: 'ai' }],
    aiGenerated: true,
  });
  assert.equal(plan.validateSync(), undefined);
  assert.match(plan.disclaimer, /not a clinical/i);

  const supportCase = new SupportCase({
    caseCode: 'MND-2026-0001',
    studentId: validId,
    requestedPath: 'mentor',
    category: 'academic_stress',
    urgency: 'high',
    title: 'Overwhelmed before midterms',
    description: 'Struggling to keep up with coursework and sleep.',
  });
  assert.equal(supportCase.validateSync(), undefined);
  assert.equal(supportCase.shareRecentCheckIns, false);

  const followUp = new FollowUp({
    caseId: validId,
    authorId: validId,
    authorRole: 'mentor',
    note: 'Discussed weekly schedule breakdown.',
  });
  assert.equal(followUp.validateSync(), undefined);

  const appt = new Appointment({
    caseId: validId,
    studentId: validId,
    counsellorId: validId,
    scheduledAt: new Date(Date.now() + 86400000),
    mode: 'video',
  });
  assert.equal(appt.validateSync(), undefined);
});
