import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  ShieldAlert,
} from 'lucide-react';
import { Card, CardHeader } from '../../components/common/Card.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { SkeletonCard } from '../../components/common/LoadingState.jsx';
import { supportApi } from '../../api/supportApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import {
  CASE_STATUS_META,
  URGENCY_META,
  formatCategory,
  formatDateTime,
} from '../../utils/formatters.js';

export function CounsellorOverviewPage() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [cases, setCases] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checkingOverdue, setCheckingOverdue] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [caseRes, apptRes] = await Promise.all([
        supportApi.listCases(),
        supportApi.listAppointments(),
      ]);
      setCases(caseRes.cases || []);
      setAppointments(apptRes.appointments || []);
    } catch (err) {
      setError(err?.message || 'Unable to load counsellor workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOverdueCheck = async () => {
    setCheckingOverdue(true);
    try {
      const res = await supportApi.escalateOverdue();
      notify({
        type: res.escalatedCount > 0 ? 'warning' : 'info',
        title: '48-hour unanswered escalation check',
        message: res.message,
      });
      await loadData();
    } catch (err) {
      notify({ type: 'error', title: 'Check failed', message: err?.message });
    } finally {
      setCheckingOverdue(false);
    }
  };

  const activeCases = cases.filter((c) => c.status !== 'resolved');
  const urgentCases = activeCases.filter(
    (c) => c.isEmergency || c.urgency === 'critical' || c.status === 'escalated'
  );
  const resolvedHistory = cases.filter((c) => c.status === 'resolved');
  const upcomingAppts = appointments.filter(
    (a) => a.status !== 'cancelled' && a.status !== 'completed'
  );

  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-r from-white via-lavender-50/70 to-softblue-50/60">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Badge tone="emerald" dot>
              Campus Counselling Workspace
            </Badge>
            <h2 className="text-2xl font-bold text-slate-900">
              Welcome, {user?.name || 'Counsellor'}
            </h2>
            <p className="text-sm text-slate-600">
              Prioritize urgent &amp; escalated cases, coordinate appointments, and maintain complete follow-up care.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              loading={checkingOverdue}
              onClick={handleOverdueCheck}
            >
              Run 48h Escalation Check
            </Button>
            <Link to="/counsellor/cases">
              <Button leftIcon={FolderKanban}>Open Case Queue</Button>
            </Link>
          </div>
        </div>
      </Card>

      {error && <ErrorMessage message={error} onRetry={loadData} />}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card hoverable>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Urgent &amp; Escalated</span>
              <ShieldAlert className="h-4 w-4 text-rose-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">{urgentCases.length}</p>
            <p className="text-xs text-slate-500 mt-1">Priority human attention</p>
          </Card>

          <Card hoverable>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Active Queue &amp; Assigned</span>
              <FolderKanban className="h-4 w-4 text-lavender-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">{activeCases.length}</p>
            <p className="text-xs text-slate-500 mt-1">Unresolved cases</p>
          </Card>

          <Card hoverable>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Upcoming Appointments</span>
              <CalendarClock className="h-4 w-4 text-softblue-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">{upcomingAppts.length}</p>
            <p className="text-xs text-slate-500 mt-1">Requests &amp; confirmed slots</p>
          </Card>

          <Card hoverable>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Resolved History</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">{resolvedHistory.length}</p>
            <p className="text-xs text-slate-500 mt-1">Completed support cases</p>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader
            title="Urgent & Intake Queue"
            subtitle="Emergency requests, escalations, and unassigned counsellor intake"
            action={
              <Link to="/counsellor/cases">
                <Button size="sm" variant="outline">
                  Manage Cases
                </Button>
              </Link>
            }
          />

          {loading ? (
            <SkeletonCard lines={4} />
          ) : activeCases.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No active counselling cases"
              description="Direct counselling requests, urgent Help Now cases, and mentor escalations appear here."
            />
          ) : (
            <div className="space-y-3">
              {activeCases.slice(0, 6).map((c) => {
                const sMeta = CASE_STATUS_META[c.status] || CASE_STATUS_META.open;
                const uMeta = URGENCY_META[c.urgency] || URGENCY_META.moderate;
                return (
                  <div
                    key={c._id}
                    className="rounded-2xl border border-lavender-100 bg-surface-canvas/70 p-4 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-lavender-800">
                        {c.caseCode} • {c.studentId?.name || 'Student'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {c.isEmergency && <Badge tone="rose">Help Now</Badge>}
                        {c.autoEscalated48h && <Badge tone="amber">48h Escalated</Badge>}
                        <Badge tone={uMeta.tone}>{uMeta.label}</Badge>
                        <Badge tone={sMeta.tone} dot>
                          {sMeta.label}
                        </Badge>
                      </div>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">{c.title}</p>
                    <p className="text-xs text-slate-500">
                      {formatCategory(c.category)} • Opened {formatDateTime(c.createdAt)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader
              title="Appointment Queue"
              action={
                <Link to="/counsellor/appointments">
                  <Button size="sm" variant="ghost">
                    Manage
                  </Button>
                </Link>
              }
            />
            {loading ? (
              <SkeletonCard lines={3} />
            ) : upcomingAppts.length === 0 ? (
              <p className="text-xs text-slate-500">No upcoming appointments.</p>
            ) : (
              <div className="space-y-2.5">
                {upcomingAppts.slice(0, 4).map((a) => (
                  <div
                    key={a._id}
                    className="rounded-xl border border-lavender-100 bg-surface-canvas p-3 text-xs space-y-1"
                  >
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-slate-900">{a.purpose}</span>
                      <Badge tone="blue">{a.status}</Badge>
                    </div>
                    <p className="text-slate-600">{a.studentId?.name || 'Student'}</p>
                    <p className="text-slate-500">{formatDateTime(a.scheduledAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Recent Support History" subtitle="Resolved cases" />
            {loading ? (
              <SkeletonCard lines={2} />
            ) : resolvedHistory.length === 0 ? (
              <p className="text-xs text-slate-500">No resolved cases recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {resolvedHistory.slice(0, 4).map((c) => (
                  <div
                    key={c._id}
                    className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3 text-xs space-y-1"
                  >
                    <div className="flex justify-between">
                      <span className="font-semibold text-slate-900">{c.caseCode}</span>
                      <Badge tone="emerald">Resolved</Badge>
                    </div>
                    <p className="text-slate-700 truncate">{c.title}</p>
                    <p className="text-slate-500">Closed {formatDateTime(c.resolvedAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
