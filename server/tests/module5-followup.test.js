import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { SupportCase } from '../src/models/SupportCase.js';
import { FollowUp } from '../src/models/FollowUp.js';
import { User } from '../src/models/User.js';
import {
  isOverdueUnanswered,
  escalateUnansweredCases,
  startEscalationScheduler,
} from '../src/services/escalationService.js';
import {
  addFollowUp,
  listCaseFollowUps,
  submitStudentFeedback,
} from '../src/controllers/followUpController.js';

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

test('isOverdueUnanswered accurately identifies unanswered cases past 48 hours', () => {
  const now = new Date('2026-12-11T12:00:00Z');
  const over48h = new Date(now.getTime() - 49 * 60 * 60 * 1000);
  const under48h = new Date(now.getTime() - 20 * 60 * 60 * 1000);

  assert.equal(
    isOverdueUnanswered({ status: 'open', firstRespondedAt: null, createdAt: over48h }, now),
    true
  );
  assert.equal(
    isOverdueUnanswered({ status: 'open', firstRespondedAt: null, createdAt: under48h }, now),
    false
  );
  assert.equal(
    isOverdueUnanswered({ status: 'open', firstRespondedAt: new Date(), createdAt: over48h }, now),
    false
  );
  assert.equal(
    isOverdueUnanswered({ status: 'resolved', firstRespondedAt: null, createdAt: over48h }, now),
    false
  );
});

test('escalateUnansweredCases atomically escalates overdue cases, records history, and prevents duplicates', async () => {
  const originalCaseFind = SupportCase.find;
  const originalFindOneAndUpdate = SupportCase.findOneAndUpdate;
  const originalUserFind = User.find;
  const originalAgg = SupportCase.aggregate;

  const counsellorId = new mongoose.Types.ObjectId();
  const capturedUpdates = [];
  const overdueCase = {
    _id: 'case_old_1',
    caseCode: 'MND-2026-OLD001',
    assignedRole: 'mentor',
    requestedPath: 'mentor',
  };
  const alreadyClaimedCase = {
    _id: 'case_old_2',
    caseCode: 'MND-2026-OLD002',
    assignedRole: 'mentor',
    requestedPath: 'mentor',
  };

  SupportCase.find = async () => [overdueCase, alreadyClaimedCase];
  SupportCase.findOneAndUpdate = async (filter, update) => {
    capturedUpdates.push({ filter, update });
    // Simulate second case already claimed by concurrent run
    if (filter._id === 'case_old_2') return null;
    return { _id: 'case_old_1', caseCode: 'MND-2026-OLD001', ...update.$set };
  };
  User.find = () => ({
    select() {
      return {
        lean: async () => [{ _id: counsellorId, name: 'Counsellor Desk', role: 'counsellor' }],
      };
    },
  });
  SupportCase.aggregate = async () => [];

  try {
    const result = await escalateUnansweredCases({ now: new Date('2026-12-11T12:00:00Z') });
    assert.equal(result.escalatedCount, 1);
    assert.deepEqual(result.escalatedCaseCodes, ['MND-2026-OLD001']);
    assert.equal(capturedUpdates[0].filter.autoEscalated48h.$ne, true);
    assert.equal(capturedUpdates[0].update.$set.status, 'escalated');
    assert.equal(capturedUpdates[0].update.$set.autoEscalated48h, true);
    assert.equal(capturedUpdates[0].update.$set.resolvedAt, null);
    assert.equal(capturedUpdates[0].update.$set.assignedTo.toString(), counsellorId.toString());
    assert.equal(capturedUpdates[0].update.$push.escalationHistory.type, 'auto_48h');
  } finally {
    SupportCase.find = originalCaseFind;
    SupportCase.findOneAndUpdate = originalFindOneAndUpdate;
    User.find = originalUserFind;
    SupportCase.aggregate = originalAgg;
  }
});

test('startEscalationScheduler skips when DB is disconnected and prevents overlapping runs', async () => {
  let runs = 0;
  let dbConnected = false;

  const scheduler = startEscalationScheduler({
    intervalMs: 60000,
    runOnStart: true,
    isDbConnectedFn: () => dbConnected,
    escalateFn: async () => {
      runs += 1;
      await new Promise((r) => setTimeout(r, 30));
      return { escalatedCount: 0, escalatedCaseCodes: [] };
    },
  });

  // Initial startup sweep skipped while DB disconnected
  assert.equal(runs, 0);

  dbConnected = true;
  const p1 = scheduler.runSweep();
  const p2 = scheduler.runSweep(); // Concurrent call should be ignored while p1 is in flight
  await Promise.all([p1, p2]);
  assert.equal(runs, 1);

  scheduler.stop();
});

test('addFollowUp allows authorized staff to log follow-up and keeps unresolved cases open', async () => {
  const originalFindById = SupportCase.findById;
  const originalFollowUpCreate = FollowUp.create;

  const mockCase = {
    _id: 'case_fu_1',
    studentId: 'stu_1',
    assignedTo: 'mentor_1',
    assignedRole: 'mentor',
    status: 'open',
    firstRespondedAt: null,
    resolvedAt: null,
    async save() {
      return this;
    },
  };

  SupportCase.findById = async () => mockCase;
  FollowUp.create = async (doc) => ({ _id: 'fu_1', ...doc });

  try {
    // Unauthorized mentor rejected
    let forbiddenErr = null;
    await addFollowUp(
      {
        params: { id: 'case_fu_1' },
        user: { id: 'wrong_mentor', role: 'mentor' },
        body: { note: 'Checking in' },
      },
      createMockRes(),
      (err) => {
        forbiddenErr = err;
      }
    );
    assert.equal(forbiddenErr.statusCode, 403);

    // Assigned mentor logs follow-up with nextFollowUpDate -> follow_up_scheduled, unresolved
    const req = {
      params: { id: 'case_fu_1' },
      user: { id: 'mentor_1', role: 'mentor' },
      body: {
        note: 'Met to discuss study schedule; will check again Friday.',
        nextFollowUpDate: '2026-12-18T10:00:00Z',
        outcome: 'check_in_logged',
      },
    };
    const res = createMockRes();
    await addFollowUp(req, res, () => {});
    assert.equal(res.statusCode, 201);
    assert.equal(mockCase.status, 'follow_up_scheduled');
    assert.equal(mockCase.resolvedAt, null);
    assert.ok(mockCase.firstRespondedAt instanceof Date);
  } finally {
    SupportCase.findById = originalFindById;
    FollowUp.create = originalFollowUpCreate;
  }
});

test('submitStudentFeedback enforces student ownership and reopens case when student still needs support', async () => {
  const originalFindById = SupportCase.findById;

  const mockCase = {
    _id: 'case_fb_1',
    studentId: 'stu_owner_1',
    status: 'resolved',
    resolvedAt: new Date(),
    studentFeedback: null,
    async save() {
      return this;
    },
  };

  SupportCase.findById = async () => mockCase;

  try {
    // Another student cannot submit feedback
    let forbiddenErr = null;
    await submitStudentFeedback(
      {
        params: { id: 'case_fb_1' },
        user: { id: 'other_student', role: 'student' },
        body: { rating: 4, feltHeard: true },
      },
      createMockRes(),
      (err) => {
        forbiddenErr = err;
      }
    );
    assert.equal(forbiddenErr.statusCode, 403);

    // Case owner submits feedback indicating stillNeedsSupport -> reopens case
    const res = createMockRes();
    await submitStudentFeedback(
      {
        params: { id: 'case_fb_1' },
        user: { id: 'stu_owner_1', role: 'student' },
        body: {
          rating: 3,
          feltHeard: false,
          comment: 'Still feeling overwhelmed with upcoming deadlines.',
          stillNeedsSupport: true,
        },
      },
      res,
      () => {}
    );
    assert.equal(res.statusCode, 200);
    assert.equal(mockCase.studentFeedback.rating, 3);
    assert.equal(mockCase.studentFeedback.helpfulness, 'somewhat_helpful');
    assert.equal(mockCase.studentFeedback.feltHeard, false);
    assert.equal(mockCase.status, 'open');
    assert.equal(mockCase.resolvedAt, null);

    // Submitting with helpfulness string only maps cleanly
    const resHelp = createMockRes();
    await submitStudentFeedback(
      {
        params: { id: 'case_fb_1' },
        user: { id: 'stu_owner_1', role: 'student' },
        body: { helpfulness: 'helpful', comment: 'Very reassuring!' },
      },
      resHelp,
      () => {}
    );
    assert.equal(resHelp.statusCode, 200);
    assert.equal(mockCase.studentFeedback.helpfulness, 'helpful');
    assert.equal(mockCase.studentFeedback.rating, 5);
    assert.equal(mockCase.studentFeedback.feltHeard, true);
  } finally {
    SupportCase.findById = originalFindById;
  }
});

test('listCaseFollowUps and addFollowUp restrict confidentialNote strictly to counsellors', async () => {
  const originalCaseFindById = SupportCase.findById;
  const originalFollowUpFind = FollowUp.find;

  const caseDoc = {
    _id: 'case_conf_1',
    studentId: 'stu_1',
    assignedTo: 'counsellor_1',
    requestedPath: 'counsellor',
  };

  SupportCase.findById = (id) => ({
    lean: async () => (id === 'case_conf_1' ? caseDoc : null),
    then(resolve, reject) {
      return Promise.resolve(id === 'case_conf_1' ? caseDoc : null).then(resolve, reject);
    },
  });

  FollowUp.find = () => ({
    populate() {
      return {
        sort() {
          return {
            lean: async () => [
              {
                _id: 'fu_1',
                note: 'Scheduled follow-up call.',
                confidentialNote: 'RESTRICTED_COUNSELLOR_CONTEXT',
                authorRole: 'counsellor',
              },
            ],
          };
        },
      };
    },
  });

  try {
    // Mentor cannot submit confidentialNote
    let mentorErr = null;
    await addFollowUp(
      {
        params: { id: 'case_conf_1' },
        user: { id: 'mentor_1', role: 'mentor' },
        body: { note: 'Checking in', confidentialNote: 'Should fail' },
      },
      createMockRes(),
      (err) => {
        mentorErr = err;
      }
    );
    assert.equal(mentorErr.statusCode, 403);

    // Student cannot see confidentialNote
    const studentRes = createMockRes();
    await listCaseFollowUps(
      { params: { id: 'case_conf_1' }, user: { id: 'stu_1', role: 'student' } },
      studentRes,
      () => {}
    );
    assert.equal(studentRes.statusCode, 200);
    assert.equal('confidentialNote' in studentRes.body.followUps[0], false);

    // Counsellor sees confidentialNote
    const counsellorRes = createMockRes();
    await listCaseFollowUps(
      { params: { id: 'case_conf_1' }, user: { id: 'counsellor_1', role: 'counsellor' } },
      counsellorRes,
      () => {}
    );
    assert.equal(counsellorRes.statusCode, 200);
    assert.equal(
      counsellorRes.body.followUps[0].confidentialNote,
      'RESTRICTED_COUNSELLOR_CONTEXT'
    );
  } finally {
    SupportCase.findById = originalCaseFindById;
    FollowUp.find = originalFollowUpFind;
  }
});
