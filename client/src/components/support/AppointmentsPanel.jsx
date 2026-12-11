import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Check, Clock, Plus, RefreshCw, XCircle } from 'lucide-react';
import { Card, CardHeader } from '../common/Card.jsx';
import { Badge } from '../common/Badge.jsx';
import { Button } from '../common/Button.jsx';
import { InputField, SelectField, TextAreaField } from '../common/FormInputs.jsx';
import { Modal } from '../common/Modal.jsx';
import { EmptyState } from '../common/EmptyState.jsx';
import { ErrorMessage } from '../common/ErrorMessage.jsx';
import { SkeletonCard } from '../common/LoadingState.jsx';
import { supportApi } from '../../api/supportApi.js';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { APPOINTMENT_STATUS_META, formatDateTime } from '../../utils/formatters.js';

const MODE_OPTIONS = [
  { value: 'in_person', label: 'In Person (Campus Wellbeing Center)' },
  { value: 'video', label: 'Video Call' },
  { value: 'phone', label: 'Phone Call' },
];

export function AppointmentsPanel({ role, cases = [] }) {
  const { notify } = useNotifications();
  const [appointments, setAppointments] = useState([]);
  const [staffOptions, setStaffOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create form state
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    purpose: '',
    date: '',
    time: '14:00',
    mode: 'in_person',
    durationMins: '45',
    caseId: '',
    assignedStaffId: '',
    preferredRole: 'counsellor',
    locationOrLink: 'Campus Wellbeing Center',
    notes: '',
  });

  // Reschedule modal state (staff)
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [reschedDate, setReschedDate] = useState('');
  const [reschedTime, setReschedTime] = useState('15:00');
  const [reschedNotes, setReschedNotes] = useState('');
  const [actionBusyId, setActionBusyId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const requests = [supportApi.listAppointments()];
      if (role === 'student') {
        requests.push(supportApi.getStaffOptions());
      }
      const [apptRes, staffRes] = await Promise.all(requests);
      setAppointments(apptRes.appointments || []);
      if (staffRes) {
        setStaffOptions(staffRes.staff || []);
      }
    } catch (err) {
      setError(err?.message || 'Unable to load appointments.');
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError('');

    if (form.purpose.trim().length < 3) {
      setFormError('Please provide an appointment purpose (at least 3 characters).');
      return;
    }
    if (!form.date || !form.time) {
      setFormError('Please choose both a date and time.');
      return;
    }
    if (role !== 'student' && !form.caseId) {
      setFormError('Please select an assigned support case to schedule for.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        purpose: form.purpose.trim(),
        date: form.date,
        time: form.time,
        mode: form.mode,
        durationMins: Number(form.durationMins) || 45,
        locationOrLink: form.locationOrLink.trim() || 'Campus Wellbeing Center',
        notes: form.notes.trim(),
      };
      if (form.caseId) payload.caseId = form.caseId;
      if (role === 'student') {
        if (form.assignedStaffId) payload.assignedStaffId = form.assignedStaffId;
        else payload.preferredRole = form.preferredRole;
      }

      await supportApi.createAppointment(payload);
      notify({
        type: 'success',
        title: role === 'student' ? 'Appointment requested' : 'Appointment scheduled',
      });
      setCreateOpen(false);
      setForm((prev) => ({ ...prev, purpose: '', notes: '' }));
      await loadData();
    } catch (err) {
      setFormError(err?.message || 'Could not create appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (id, action, extra = {}) => {
    setActionBusyId(id);
    try {
      await supportApi.updateAppointment(id, { action, ...extra });
      notify({
        type: 'success',
        title: `Appointment ${action === 'accept' ? 'confirmed' : `${action}d`}`,
      });
      setRescheduleTarget(null);
      await loadData();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Action failed',
        message: err?.message || 'Unable to update appointment.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    await handleAction(rescheduleTarget._id, 'reschedule', {
      date: reschedDate,
      time: reschedTime,
      notes: reschedNotes,
    });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title={role === 'student' ? 'Appointments & Sessions' : 'Appointment Management'}
          subtitle={
            role === 'student'
              ? 'Request 1-on-1 wellbeing sessions and track confirmations.'
              : 'Accept, reschedule, complete, or cancel assigned student sessions.'
          }
          action={
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={loadData} leftIcon={RefreshCw}>
                Refresh
              </Button>
              {(role === 'student' || cases.length > 0) && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                  leftIcon={Plus}
                >
                  {role === 'student' ? 'Request Appointment' : 'Schedule Session'}
                </Button>
              )}
            </div>
          }
        />

        {error && <ErrorMessage message={error} onRetry={loadData} className="mb-4" />}

        {loading ? (
          <div className="space-y-3">
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
        ) : appointments.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="No appointments scheduled"
            description={
              role === 'student'
                ? 'Request a session with a faculty mentor or campus counsellor whenever you would like to talk.'
                : 'Appointments requested by students or scheduled from assigned cases appear here.'
            }
          />
        ) : (
          <div className="space-y-3">
            {appointments.map((appt) => {
              const statusMeta = APPOINTMENT_STATUS_META[appt.status] || APPOINTMENT_STATUS_META.scheduled;
              const isTerminal = appt.status === 'cancelled' || appt.status === 'completed';
              const staffPerson = appt.assignedStaffId || appt.counsellorId;

              return (
                <div
                  key={appt._id}
                  className="rounded-2xl border border-lavender-100 bg-surface-canvas/70 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={statusMeta.tone} dot>
                        {statusMeta.label}
                      </Badge>
                      <Badge tone="slate">{appt.mode?.replace('_', ' ')}</Badge>
                      {appt.caseId?.caseCode && (
                        <Badge tone="lavender">{appt.caseId.caseCode}</Badge>
                      )}
                    </div>

                    <h4 className="text-sm font-semibold text-slate-900">{appt.purpose}</h4>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-lavender-600" />
                        {formatDateTime(appt.scheduledAt)} ({appt.durationMins} min)
                      </span>
                      {role === 'student' ? (
                        <span>
                          With: {staffPerson?.name || `Pending ${appt.assignedStaffRole || 'staff'} assignment`}
                        </span>
                      ) : (
                        <span>
                          Student: {appt.studentId?.name || 'Student'}{' '}
                          {appt.studentId?.department ? `(${appt.studentId.department})` : ''}
                        </span>
                      )}
                      {appt.locationOrLink && <span>Location: {appt.locationOrLink}</span>}
                    </div>

                    {appt.notes && (
                      <p className="text-xs text-slate-500 pt-0.5">Notes: {appt.notes}</p>
                    )}
                  </div>

                  {!isTerminal && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {role !== 'student' && (
                        <>
                          {appt.status !== 'confirmed' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={actionBusyId === appt._id}
                              leftIcon={Check}
                              onClick={() => handleAction(appt._id, 'accept')}
                            >
                              Accept
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={actionBusyId === appt._id}
                            onClick={() => {
                              setRescheduleTarget(appt);
                              setReschedDate(appt.appointmentDate || '');
                              setReschedTime(appt.appointmentTime || '15:00');
                              setReschedNotes(appt.notes || '');
                            }}
                          >
                            Reschedule
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            loading={actionBusyId === appt._id}
                            onClick={() => handleAction(appt._id, 'complete')}
                          >
                            Complete
                          </Button>
                        </>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={actionBusyId === appt._id}
                        leftIcon={XCircle}
                        className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        onClick={() => handleAction(appt._id, 'cancel')}
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Create / Request Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title={role === 'student' ? 'Request an Appointment' : 'Schedule Student Session'}
        subtitle="Choose a future date and time."
      >
        <form onSubmit={handleCreate} className="space-y-4" noValidate>
          {formError && <ErrorMessage message={formError} onDismiss={() => setFormError('')} />}

          <InputField
            id="appt-purpose"
            label="Session purpose"
            placeholder="e.g., Managing mid-semester workload and sleep"
            value={form.purpose}
            onChange={(e) => setForm((p) => ({ ...p, purpose: e.target.value }))}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <InputField
              id="appt-date"
              label="Date"
              type="date"
              value={form.date}
              onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
              required
            />
            <InputField
              id="appt-time"
              label="Time (UTC / 24h)"
              type="time"
              value={form.time}
              onChange={(e) => setForm((p) => ({ ...p, time: e.target.value }))}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <SelectField
              id="appt-mode"
              label="Session mode"
              value={form.mode}
              onChange={(e) => setForm((p) => ({ ...p, mode: e.target.value }))}
              options={MODE_OPTIONS}
            />
            <InputField
              id="appt-location"
              label="Location or meeting link"
              value={form.locationOrLink}
              onChange={(e) => setForm((p) => ({ ...p, locationOrLink: e.target.value }))}
            />
          </div>

          {cases.length > 0 && (
            <SelectField
              id="appt-case"
              label={role === 'student' ? 'Link support case (optional)' : 'Select assigned case'}
              value={form.caseId}
              onChange={(e) => setForm((p) => ({ ...p, caseId: e.target.value }))}
              required={role !== 'student'}
              options={[
                { value: '', label: role === 'student' ? 'No linked case' : 'Choose a case...' },
                ...cases.map((c) => ({
                  value: c._id,
                  label: `${c.caseCode} — ${c.title}`,
                })),
              ]}
            />
          )}

          {role === 'student' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <SelectField
                id="appt-pref-role"
                label="Support type"
                value={form.preferredRole}
                onChange={(e) => setForm((p) => ({ ...p, preferredRole: e.target.value }))}
                options={[
                  { value: 'counsellor', label: 'Campus Counsellor' },
                  { value: 'mentor', label: 'Faculty Mentor' },
                ]}
              />
              <SelectField
                id="appt-staff"
                label="Preferred staff (optional)"
                value={form.assignedStaffId}
                onChange={(e) => setForm((p) => ({ ...p, assignedStaffId: e.target.value }))}
                options={[
                  { value: '', label: 'Auto-assign available staff' },
                  ...staffOptions.map((s) => ({
                    value: s._id,
                    label: `${s.name} (${s.role})`,
                  })),
                ]}
              />
            </div>
          )}

          <TextAreaField
            id="appt-notes"
            label="Additional notes (optional)"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {role === 'student' ? 'Submit Request' : 'Schedule Appointment'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal (staff) */}
      <Modal
        isOpen={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Reschedule Appointment"
        subtitle={rescheduleTarget?.purpose || ''}
      >
        <form onSubmit={handleRescheduleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <InputField
              id="resched-date"
              label="New date"
              type="date"
              value={reschedDate}
              onChange={(e) => setReschedDate(e.target.value)}
              required
            />
            <InputField
              id="resched-time"
              label="New time"
              type="time"
              value={reschedTime}
              onChange={(e) => setReschedTime(e.target.value)}
              required
            />
          </div>
          <TextAreaField
            id="resched-notes"
            label="Reason / note"
            rows={2}
            value={reschedNotes}
            onChange={(e) => setReschedNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRescheduleTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={actionBusyId === rescheduleTarget?._id}>
              Save New Time
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
