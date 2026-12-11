import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { CheckIn } from '../src/models/CheckIn.js';
import { ActionPlan } from '../src/models/ActionPlan.js';
import { SupportCase } from '../src/models/SupportCase.js';
import { FollowUp } from '../src/models/FollowUp.js';
import { Appointment } from '../src/models/Appointment.js';
import { escalateUnansweredCases } from '../src/services/escalationService.js';

const RUN_TAG = `e2e-${Date.now()}`;

async function api(baseUrl, path, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test('Live MongoDB E2E Integration: Auth, Check-Ins, Support Workflow, Escalation, Appointments & Admin Privacy', async (t) => {
  const connected = await connectDB();
  if (!connected) {
    t.skip('MONGO_URI not connected; skipping live integration suite.');
    return;
  }

  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const createdUserIds = [];
  const createdCaseIds = [];
  const createdCheckInIds = [];
  const createdPlanIds = [];
  const createdApptIds = [];

  try {
    // 1. Verify /api/health
    const health = await api(baseUrl, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.database.connected, true);

    // 2. Register Student A, Student B, Mentor, Counsellor, Admin
    const registerUser = async (name, role, extra = {}) => {
      const email = `${RUN_TAG}-${role}-${Math.random().toString(36).slice(2, 6)}@mindora-test.local`;
      const res = await api(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: { name, email, password: 'TestPassword123!', role, ...extra },
      });
      assert.equal(res.status, 201, `Failed registering ${role}: ${JSON.stringify(res.data)}`);
      createdUserIds.push(res.data.user.id);
      return { email, token: res.data.token, user: res.data.user };
    };

    const studentA = await registerUser('Student Alpha', 'student', { department: 'CS', yearOfStudy: '2nd Year' });
    const studentB = await registerUser('Student Beta', 'student', { department: 'Math', yearOfStudy: '3rd Year' });
    const mentor = await registerUser('Prof. Mentor', 'mentor', { department: 'CS', specialization: 'Academic' });
    const counsellor = await registerUser('Dr. Counsellor', 'counsellor', { specialization: 'Student Wellbeing' });
    const admin = await registerUser('Campus Admin', 'admin');

    // Login & JWT persistence verification (/api/auth/me)
    const loginRes = await api(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: studentA.email, password: 'TestPassword123!' },
    });
    assert.equal(loginRes.status, 200);
    const meRes = await api(baseUrl, '/api/auth/me', { token: loginRes.data.token });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.email, studentA.email);

    // 3. Student Check-Ins, Trends, Early Warning & Cross-Student Isolation
    const privateJournalText = `PRIVATE_JOURNAL_SECRET_${RUN_TAG}`;
    const checkInPayloads = [
      { moodScore: 8, stressScore: 3, checkInDate: '2026-12-06', concernCategory: 'none' },
      { moodScore: 7, stressScore: 4, checkInDate: '2026-12-07', concernCategory: 'none' },
      { moodScore: 7, stressScore: 4, checkInDate: '2026-12-08', concernCategory: 'academic_stress' },
      { moodScore: 5, stressScore: 6, checkInDate: '2026-12-09', concernCategory: 'academic_stress' },
      { moodScore: 4, stressScore: 8, checkInDate: '2026-12-10', concernCategory: 'academic_stress' },
      { moodScore: 4, stressScore: 9, checkInDate: '2026-12-11', concernCategory: 'anxiety_overwhelm', reflectionNote: privateJournalText },
    ];
    for (const payload of checkInPayloads) {
      const chk = await api(baseUrl, '/api/checkins', {
        method: 'POST',
        token: studentA.token,
        body: payload,
      });
      assert.equal(chk.status, 201);
      createdCheckInIds.push(chk.data.checkIn._id);
    }

    const trendsRes = await api(baseUrl, '/api/checkins/trends?days=30', { token: studentA.token });
    assert.equal(trendsRes.status, 200);
    assert.equal(trendsRes.data.trends.totalCheckIns, 6);
    assert.equal(trendsRes.data.earlyWarning.status, 'elevated');
    assert.ok(trendsRes.data.earlyWarning.alerts.length >= 1);

    // Cross-student isolation: Student B sees 0 of Student A's check-ins
    const studentBCheckIns = await api(baseUrl, '/api/checkins', { token: studentB.token });
    assert.equal(studentBCheckIns.status, 200);
    assert.equal(studentBCheckIns.data.count, 0);

    // 4. Action Plans + Graceful Missing Gemini Key Behavior
    const manualPlan = await api(baseUrl, '/api/action-plans', {
      method: 'POST',
      token: studentA.token,
      body: { title: 'Finals Calm Plan', steps: ['Break study into 45m blocks'] },
    });
    assert.equal(manualPlan.status, 201);
    createdPlanIds.push(manualPlan.data.plan._id);

    const stepId = manualPlan.data.plan.steps[0]._id;
    const toggleRes = await api(
      baseUrl,
      `/api/action-plans/${manualPlan.data.plan._id}/steps/${stepId}`,
      { method: 'PATCH', token: studentA.token, body: { completed: true } }
    );
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.data.plan.status, 'completed');

    if (!health.data.ai.configured) {
      const aiGenRes = await api(baseUrl, '/api/action-plans/generate', {
        method: 'POST',
        token: studentA.token,
        body: { focusGoal: 'Reduce exam stress' },
      });
      assert.equal(aiGenRes.status, 503);
      assert.equal(aiGenRes.data.error, 'AI_UNAVAILABLE');
    }

    // 5. Complete End-to-End Support Workflow
    const createCaseRes = await api(baseUrl, '/api/cases', {
      method: 'POST',
      token: studentA.token,
      body: {
        title: `Need guidance on workload (${RUN_TAG})`,
        description: 'Overwhelmed by overlapping project deadlines.',
        category: 'academic_stress',
        urgency: 'high',
        requestedPath: 'mentor',
        shareRecentCheckIns: true,
        consentToAiSummary: false,
      },
    });
    assert.equal(createCaseRes.status, 201);
    const caseId = createCaseRes.data.supportCase._id;
    createdCaseIds.push(caseId);
    assert.ok(createCaseRes.data.supportCase.consentRecordedAt);

    // Cross-student & unauthorized access check
    const studentBView = await api(baseUrl, `/api/cases/${caseId}`, { token: studentB.token });
    assert.equal(studentBView.status, 403);

    // Assigned mentor views case -> gets numeric check-ins, NEVER private reflectionNote
    const mentorCases = await api(baseUrl, '/api/cases', { token: mentor.token });
    assert.equal(mentorCases.status, 200);
    assert.ok(mentorCases.data.cases.some((c) => c._id === caseId));

    const mentorDetail = await api(baseUrl, `/api/cases/${caseId}`, { token: mentor.token });
    assert.equal(mentorDetail.status, 200);
    assert.equal(JSON.stringify(mentorDetail.data).includes(privateJournalText), false);
    assert.ok(mentorDetail.data.consentedCheckInSummary.length > 0);

    // Mentor updates status -> in_review (stamps firstRespondedAt)
    const statusRes = await api(baseUrl, `/api/cases/${caseId}/status`, {
      method: 'PATCH',
      token: mentor.token,
      body: { status: 'in_review' },
    });
    assert.equal(statusRes.status, 200);
    assert.ok(statusRes.data.supportCase.firstRespondedAt);

    // Mentor records follow-up
    const fuRes = await api(baseUrl, `/api/cases/${caseId}/followups`, {
      method: 'POST',
      token: mentor.token,
      body: { note: 'Discussed assignment extensions.', outcome: 'check_in_logged' },
    });
    assert.equal(fuRes.status, 201);

    // Student sees follow-up
    const studentFuList = await api(baseUrl, `/api/cases/${caseId}/followups`, {
      token: studentA.token,
    });
    assert.equal(studentFuList.status, 200);
    assert.equal(studentFuList.data.count, 1);

    // Mentor escalates to Counsellor
    const escRes = await api(baseUrl, `/api/cases/${caseId}/status`, {
      method: 'PATCH',
      token: mentor.token,
      body: { status: 'escalated', escalationReason: 'Student would benefit from counselling.' },
    });
    assert.equal(escRes.status, 200);
    assert.equal(escRes.data.supportCase.status, 'escalated');
    assert.equal(escRes.data.supportCase.escalationHistory.length, 1);

    // Counsellor sees escalated case & schedules appointment
    const futureDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const apptRes = await api(baseUrl, '/api/appointments', {
      method: 'POST',
      token: counsellor.token,
      body: {
        caseId,
        purpose: 'Counselling intake session',
        date: futureDate,
        time: '15:00',
        mode: 'video',
      },
    });
    assert.equal(apptRes.status, 201);
    createdApptIds.push(apptRes.data.appointment._id);

    // Counsellor resolves case
    const resolveRes = await api(baseUrl, `/api/cases/${caseId}/status`, {
      method: 'PATCH',
      token: counsellor.token,
      body: { status: 'resolved', resolutionSummary: 'Ongoing support plan established.' },
    });
    assert.equal(resolveRes.status, 200);
    assert.ok(resolveRes.data.supportCase.resolvedAt);

    // Student submits feedback with stillNeedsSupport: true -> reopens unresolved case
    const fbRes = await api(baseUrl, `/api/cases/${caseId}/feedback`, {
      method: 'POST',
      token: studentA.token,
      body: {
        rating: 4,
        feltHeard: true,
        comment: 'Helpful session, would like one more check-in next week.',
        stillNeedsSupport: true,
      },
    });
    assert.equal(fbRes.status, 200);
    assert.equal(fbRes.data.supportCase.status, 'open');
    assert.equal(fbRes.data.supportCase.resolvedAt, null);

    // 6. Urgent "I Need Help Now" routing
    const urgentRes = await api(baseUrl, '/api/cases', {
      method: 'POST',
      token: studentA.token,
      body: {
        description: 'Urgent distress test case.',
        isEmergency: true,
        shareRecentCheckIns: false,
      },
    });
    assert.equal(urgentRes.status, 201);
    createdCaseIds.push(urgentRes.data.supportCase._id);
    assert.equal(urgentRes.data.supportCase.requestedPath, 'counsellor');
    assert.equal(urgentRes.data.supportCase.urgency, 'critical');

    // 7. Automatic 48-hour escalation persistence & no duplicate escalation
    const backdated = await SupportCase.create({
      caseCode: `MND-E2E-${Date.now()}`,
      studentId: studentA.user.id,
      assignedTo: mentor.user.id,
      assignedRole: 'mentor',
      requestedPath: 'mentor',
      category: 'general',
      urgency: 'moderate',
      title: 'Overdue unanswered test case',
      description: 'Testing 48-hour automatic escalation.',
      status: 'open',
      firstRespondedAt: null,
      createdAt: new Date(Date.now() - 50 * 60 * 60 * 1000),
    });
    createdCaseIds.push(backdated._id.toString());

    const sweep1 = await escalateUnansweredCases();
    assert.ok(sweep1.escalatedCaseCodes.includes(backdated.caseCode));
    const sweep2 = await escalateUnansweredCases();
    assert.equal(sweep2.escalatedCaseCodes.includes(backdated.caseCode), false);

    const updatedBackdated = await SupportCase.findById(backdated._id).lean();
    assert.equal(updatedBackdated.status, 'escalated');
    assert.equal(updatedBackdated.autoEscalated48h, true);
    assert.equal(updatedBackdated.resolvedAt, null);
    assert.equal(updatedBackdated.escalationHistory.length, 1);

    // 8. Admin Privacy & RBAC
    const studentAdminTry = await api(baseUrl, '/api/admin/analytics', { token: studentA.token });
    assert.equal(studentAdminTry.status, 403);

    const adminRes = await api(baseUrl, '/api/admin/analytics', { token: admin.token });
    assert.equal(adminRes.status, 200);
    const serializedAnalytics = JSON.stringify(adminRes.data);
    assert.equal(serializedAnalytics.includes(privateJournalText), false);
    assert.equal(serializedAnalytics.includes(studentA.email), false);
    assert.equal(serializedAnalytics.includes('Student Alpha'), false);
  } finally {
    // Clean up ONLY test documents created during this E2E run
    if (createdApptIds.length) await Appointment.deleteMany({ _id: { $in: createdApptIds } });
    if (createdCaseIds.length) {
      await FollowUp.deleteMany({ caseId: { $in: createdCaseIds } });
      await SupportCase.deleteMany({ _id: { $in: createdCaseIds } });
    }
    if (createdPlanIds.length) await ActionPlan.deleteMany({ _id: { $in: createdPlanIds } });
    if (createdCheckInIds.length) await CheckIn.deleteMany({ _id: { $in: createdCheckInIds } });
    if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } });

    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
  }
});
