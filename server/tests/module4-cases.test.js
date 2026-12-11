import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { SupportCase } from '../src/models/SupportCase.js';
import { CheckIn } from '../src/models/CheckIn.js';
import {
  generateUniqueCaseCode,
  findLeastLoadedAssignee,
} from '../src/services/assignmentService.js';
import {
  createSupportCase,
  getSupportCaseById,
  updateSupportCaseStatus,
} from '../src/controllers/caseController.js';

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

test('generateUniqueCaseCode generates MND-YYYY-* format codes', async () => {
  const originalExists = SupportCase.exists;
  SupportCase.exists = async () => null;
  try {
    const code = await generateUniqueCaseCode();
    assert.match(code, /^MND-\d{4}-[A-F0-9]{6}$/);
  } finally {
    SupportCase.exists = originalExists;
  }
});

test('findLeastLoadedAssignee selects staff member with lowest unresolved caseload', async () => {
  const originalUserFind = User.find;
  const originalAgg = SupportCase.aggregate;

  const m1 = new mongoose.Types.ObjectId();
  const m2 = new mongoose.Types.ObjectId();

  User.find = () => ({
    select() {
      return {
        lean: async () => [
          { _id: m1, name: 'Mentor Busy', role: 'mentor' },
          { _id: m2, name: 'Mentor Available', role: 'mentor' },
        ],
      };
    },
  });

  SupportCase.aggregate = async () => [
    { _id: m1, activeCount: 4 },
    { _id: m2, activeCount: 1 },
  ];

  try {
    const chosen = await findLeastLoadedAssignee('mentor');
    assert.equal(chosen._id.toString(), m2.toString());
  } finally {
    User.find = originalUserFind;
    SupportCase.aggregate = originalAgg;
  }
});

test('createSupportCase routes emergency requests to counsellor and records consent timestamps', async () => {
  const originalExists = SupportCase.exists;
  const originalUserFind = User.find;
  const originalAgg = SupportCase.aggregate;
  const originalCaseCreate = SupportCase.create;
  const originalCheckInFind = CheckIn.find;

  const counsellorId = new mongoose.Types.ObjectId();
  let savedCaseDoc = null;

  SupportCase.exists = async () => null;
  User.find = (query) => ({
    select() {
      return {
        lean: async () =>
          query.role === 'counsellor'
            ? [{ _id: counsellorId, name: 'Dr. Maya Rao', role: 'counsellor' }]
            : [],
      };
    },
  });
  SupportCase.aggregate = async () => [];
  CheckIn.find = () => ({
    sort() {
      return {
        limit() {
          return {
            select() {
              return { lean: async () => [] };
            },
          };
        },
      };
    },
  });
  SupportCase.create = async (doc) => {
    savedCaseDoc = doc;
    return { _id: 'case_99', ...doc };
  };

  try {
    const req = {
      user: { id: 'stu_1', role: 'student' },
      body: {
        description: 'Feeling overwhelmed and need to speak with someone today.',
        requestedPath: 'mentor',
        isEmergency: true,
        shareRecentCheckIns: true,
        consentToAiSummary: false,
      },
    };
    const res = createMockRes();
    await createSupportCase(req, res, () => {});

    assert.equal(res.statusCode, 201);
    assert.equal(savedCaseDoc.requestedPath, 'counsellor');
    assert.equal(savedCaseDoc.urgency, 'critical');
    assert.equal(savedCaseDoc.category, 'crisis_urgent');
    assert.equal(savedCaseDoc.assignedTo.toString(), counsellorId.toString());
    assert.equal(savedCaseDoc.shareRecentCheckIns, true);
    assert.ok(savedCaseDoc.consentRecordedAt instanceof Date);
    assert.equal(savedCaseDoc.aiSummary.status, 'not_requested');
    assert.ok(Array.isArray(res.body.crisisResources) && res.body.crisisResources.length === 1);
  } finally {
    SupportCase.exists = originalExists;
    User.find = originalUserFind;
    SupportCase.aggregate = originalAgg;
    SupportCase.create = originalCaseCreate;
    CheckIn.find = originalCheckInFind;
  }
});

test('getSupportCaseById enforces strict access control and excludes private reflectionNote', async () => {
  const originalFindById = SupportCase.findById;
  const originalCheckInFind = CheckIn.find;
  let capturedSelect = '';

  const caseDoc = {
    _id: 'case_1',
    studentId: { _id: 'stu_owner' },
    assignedTo: { _id: 'mentor_owner' },
    requestedPath: 'mentor',
    shareRecentCheckIns: true,
  };

  SupportCase.findById = () => ({
    populate() {
      return {
        populate() {
          return {
            lean: async () => caseDoc,
          };
        },
      };
    },
  });

  CheckIn.find = () => ({
    sort() {
      return {
        limit() {
          return {
            select(fields) {
              capturedSelect = fields;
              return {
                lean: async () => [
                  { checkInDate: '2026-12-11', moodScore: 5, stressScore: 7 },
                ],
              };
            },
          };
        },
      };
    },
  });

  try {
    // Unassigned mentor is rejected with 403
    const forbiddenReq = {
      params: { id: 'case_1' },
      user: { id: 'other_mentor', role: 'mentor' },
    };
    let forbiddenErr = null;
    await getSupportCaseById(forbiddenReq, createMockRes(), (err) => {
      forbiddenErr = err;
    });
    assert.equal(forbiddenErr.statusCode, 403);

    // Assigned mentor succeeds and reflectionNote is never selected
    const allowedReq = {
      params: { id: 'case_1' },
      user: { id: 'mentor_owner', role: 'mentor' },
    };
    const res = createMockRes();
    await getSupportCaseById(allowedReq, res, () => {});
    assert.equal(res.statusCode, 200);
    assert.equal(capturedSelect.includes('reflectionNote'), false);
    assert.equal(res.body.consentedCheckInSummary.length, 1);
  } finally {
    SupportCase.findById = originalFindById;
    CheckIn.find = originalCheckInFind;
  }
});

test('updateSupportCaseStatus stamps firstRespondedAt, resolvedAt, and reassigns on escalation', async () => {
  const originalFindById = SupportCase.findById;
  const originalUserFind = User.find;
  const originalAgg = SupportCase.aggregate;

  const counsellorId = new mongoose.Types.ObjectId();
  const mockCase = {
    _id: 'case_55',
    studentId: 'stu_1',
    assignedTo: 'mentor_1',
    assignedRole: 'mentor',
    requestedPath: 'mentor',
    status: 'open',
    firstRespondedAt: null,
    resolvedAt: null,
    async save() {
      return this;
    },
  };

  SupportCase.findById = async () => mockCase;
  User.find = () => ({
    select() {
      return {
        lean: async () => [{ _id: counsellorId, name: 'Counsellor One', role: 'counsellor' }],
      };
    },
  });
  SupportCase.aggregate = async () => [];

  try {
    // First response -> in_review
    const req1 = {
      params: { id: 'case_55' },
      user: { id: 'mentor_1', role: 'mentor' },
      body: { status: 'in_review' },
    };
    const res1 = createMockRes();
    await updateSupportCaseStatus(req1, res1, () => {});
    assert.equal(res1.statusCode, 200);
    assert.ok(mockCase.firstRespondedAt instanceof Date);
    assert.equal(mockCase.status, 'in_review');

    // Escalate -> escalated to counsellor
    const req2 = {
      params: { id: 'case_55' },
      user: { id: 'mentor_1', role: 'mentor' },
      body: { status: 'escalated', escalationReason: 'Student requested counselling' },
    };
    const res2 = createMockRes();
    await updateSupportCaseStatus(req2, res2, () => {});
    assert.equal(res2.statusCode, 200);
    assert.equal(mockCase.status, 'escalated');
    assert.equal(mockCase.assignedTo.toString(), counsellorId.toString());
    assert.equal(mockCase.assignedRole, 'counsellor');

    // Resolve by counsellor -> stamps resolvedAt
    const req3 = {
      params: { id: 'case_55' },
      user: { id: counsellorId.toString(), role: 'counsellor' },
      body: { status: 'resolved', resolutionSummary: 'Connected with ongoing support.' },
    };
    const res3 = createMockRes();
    await updateSupportCaseStatus(req3, res3, () => {});
    assert.equal(res3.statusCode, 200);
    assert.equal(mockCase.status, 'resolved');
    assert.ok(mockCase.resolvedAt instanceof Date);
  } finally {
    SupportCase.findById = originalFindById;
    User.find = originalUserFind;
    SupportCase.aggregate = originalAgg;
  }
});
