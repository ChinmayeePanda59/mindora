import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Appointment } from '../src/models/Appointment.js';
import { SupportCase } from '../src/models/SupportCase.js';
import { User } from '../src/models/User.js';
import {
  parseAndValidateSchedule,
  createAppointment,
  listAppointments,
  getAppointmentById,
  updateAppointment,
} from '../src/controllers/appointmentController.js';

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

function futureDateStrings(daysAhead = 3) {
  const dt = new Date(Date.now() + daysAhead * 86400000);
  const iso = dt.toISOString();
  return {
    iso,
    date: iso.slice(0, 10),
    time: '14:30',
  };
}

test('parseAndValidateSchedule validates date/time formats and rejects past timestamps', () => {
  const { date, time } = futureDateStrings(2);
  const parsed = parseAndValidateSchedule({ date, time });
  assert.equal(parsed.appointmentDate, date);
  assert.equal(parsed.appointmentTime, time);
  assert.ok(parsed.scheduledAt instanceof Date);

  assert.throws(
    () => parseAndValidateSchedule({ date: '2020-01-01', time: '10:00' }),
    (err) => err.code === 'PAST_APPOINTMENT_TIME'
  );

  assert.throws(
    () => parseAndValidateSchedule({ date: '12/15/2026', time: '10:00' }),
    (err) => err.code === 'INVALID_DATE'
  );

  assert.throws(
    () => parseAndValidateSchedule({ date, time: '25:99' }),
    (err) => err.code === 'INVALID_TIME'
  );
});

test('createAppointment allows students to request appointments and blocks linking another student case', async () => {
  const originalCaseFindById = SupportCase.findById;
  const originalUserFind = User.find;
  const originalAgg = SupportCase.aggregate;
  const originalApptCreate = Appointment.create;

  const counsellorId = new mongoose.Types.ObjectId();
  const { date, time } = futureDateStrings(2);
  let capturedDoc = null;

  SupportCase.findById = async (id) =>
    id === 'other_case'
      ? { _id: 'other_case', studentId: 'another_student' }
      : null;

  User.find = () => ({
    select() {
      return {
        lean: async () => [{ _id: counsellorId, name: 'Dr. Kavya', role: 'counsellor' }],
      };
    },
  });
  SupportCase.aggregate = async () => [];
  Appointment.create = async (doc) => {
    capturedDoc = doc;
    return { _id: 'appt_1', ...doc };
  };

  try {
    // Linking another student's case is forbidden
    let forbiddenErr = null;
    await createAppointment(
      {
        user: { id: 'stu_1', role: 'student' },
        body: {
          caseId: 'other_case',
          purpose: 'Check in on exam stress',
          date,
          time,
        },
      },
      createMockRes(),
      (err) => {
        forbiddenErr = err;
      }
    );
    assert.equal(forbiddenErr.statusCode, 403);

    // Valid student request
    const res = createMockRes();
    await createAppointment(
      {
        user: { id: 'stu_1', role: 'student' },
        body: {
          purpose: 'Talk through semester workload and sleep',
          date,
          time,
          mode: 'video',
          preferredRole: 'counsellor',
        },
      },
      res,
      () => {}
    );
    assert.equal(res.statusCode, 201);
    assert.equal(capturedDoc.studentId, 'stu_1');
    assert.equal(capturedDoc.status, 'requested');
    assert.equal(capturedDoc.assignedStaffId.toString(), counsellorId.toString());
    assert.equal(capturedDoc.appointmentDate, date);
    assert.equal(capturedDoc.appointmentTime, time);
    assert.equal(capturedDoc.purpose, 'Talk through semester workload and sleep');
  } finally {
    SupportCase.findById = originalCaseFindById;
    User.find = originalUserFind;
    SupportCase.aggregate = originalAgg;
    Appointment.create = originalApptCreate;
  }
});

test('listAppointments strictly enforces student and mentor query scoping', async () => {
  const originalFind = Appointment.find;
  const capturedFilters = [];

  Appointment.find = (filter) => {
    capturedFilters.push(filter);
    return {
      populate() {
        return this;
      },
      sort() {
        return { lean: async () => [] };
      },
    };
  };

  try {
    await listAppointments(
      { user: { id: 'student_abc', role: 'student' }, query: {} },
      createMockRes(),
      () => {}
    );
    assert.deepEqual(capturedFilters[0], { studentId: 'student_abc' });

    await listAppointments(
      { user: { id: 'mentor_xyz', role: 'mentor' }, query: {} },
      createMockRes(),
      () => {}
    );
    assert.deepEqual(capturedFilters[1], { assignedStaffId: 'mentor_xyz' });
  } finally {
    Appointment.find = originalFind;
  }
});

test('getAppointmentById and updateAppointment enforce RBAC, ownership, and state transitions', async () => {
  const originalFindById = Appointment.findById;
  const { date, time } = futureDateStrings(4);

  const mockAppt = {
    _id: 'appt_77',
    studentId: 'stu_owner',
    assignedStaffId: 'mentor_owner',
    counsellorId: null,
    assignedStaffRole: 'mentor',
    status: 'requested',
    scheduledAt: new Date(Date.now() + 86400000),
    async save() {
      return this;
    },
  };

  // getAppointmentById uses populate chain, updateAppointment uses direct await
  Appointment.findById = (id) => {
    const queryObj = {
      populate() {
        return this;
      },
      lean: async () => (id === 'appt_77' ? mockAppt : null),
      then(resolve, reject) {
        return Promise.resolve(id === 'appt_77' ? mockAppt : null).then(resolve, reject);
      },
    };
    return queryObj;
  };

  try {
    // Unrelated student cannot view
    let viewErr = null;
    await getAppointmentById(
      { params: { id: 'appt_77' }, user: { id: 'other_student', role: 'student' } },
      createMockRes(),
      (err) => {
        viewErr = err;
      }
    );
    assert.equal(viewErr.statusCode, 403);

    // Student owner cannot accept appointment
    let acceptErr = null;
    await updateAppointment(
      {
        params: { id: 'appt_77' },
        user: { id: 'stu_owner', role: 'student' },
        body: { action: 'accept' },
      },
      createMockRes(),
      (err) => {
        acceptErr = err;
      }
    );
    assert.equal(acceptErr.statusCode, 403);

    // Assigned mentor accepts -> confirmed
    const resAccept = createMockRes();
    await updateAppointment(
      {
        params: { id: 'appt_77' },
        user: { id: 'mentor_owner', role: 'mentor' },
        body: { action: 'accept', notes: 'Looking forward to meeting.' },
      },
      resAccept,
      () => {}
    );
    assert.equal(resAccept.statusCode, 200);
    assert.equal(mockAppt.status, 'confirmed');

    // Assigned mentor reschedules -> rescheduled
    const resResched = createMockRes();
    await updateAppointment(
      {
        params: { id: 'appt_77' },
        user: { id: 'mentor_owner', role: 'mentor' },
        body: { action: 'reschedule', date, time },
      },
      resResched,
      () => {}
    );
    assert.equal(resResched.statusCode, 200);
    assert.equal(mockAppt.status, 'rescheduled');
    assert.equal(mockAppt.appointmentDate, date);

    // Student owner cancels -> cancelled
    const resCancel = createMockRes();
    await updateAppointment(
      {
        params: { id: 'appt_77' },
        user: { id: 'stu_owner', role: 'student' },
        body: { action: 'cancel' },
      },
      resCancel,
      () => {}
    );
    assert.equal(resCancel.statusCode, 200);
    assert.equal(mockAppt.status, 'cancelled');

    // Cancelled appointment cannot be modified further
    let immutableErr = null;
    await updateAppointment(
      {
        params: { id: 'appt_77' },
        user: { id: 'mentor_owner', role: 'mentor' },
        body: { action: 'accept' },
      },
      createMockRes(),
      (err) => {
        immutableErr = err;
      }
    );
    assert.equal(immutableErr.statusCode, 400);
    assert.equal(immutableErr.code, 'IMMUTABLE_APPOINTMENT');
  } finally {
    Appointment.findById = originalFindById;
  }
});
