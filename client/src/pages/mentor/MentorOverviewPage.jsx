import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Clock, FolderKanban, Sparkles } from 'lucide-react';
import { Card, CardHeader } from '../../components/common/Card.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { SkeletonCard } from '../../components/common/LoadingState.jsx';
import { supportApi } from '../../api/supportApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  CASE_STATUS_META,
  URGENCY_META,
  formatCategory,
  formatDateTime,
} from '../../utils/formatters.js';

export function MentorOverviewPage() {
  const { user } = useAuth();
  const [cases, setCases] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
      setError(err?.message || 'Unable to load mentor dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const pendingCases = cases.filter((c) => c.status === 'open');
  const activeCases = cases.filter((c) => c.status !== 'resolved');
  const upcomingAppts = appointments.filter(
    (a) => a.status !== 'cancelled' && a.status !== 'completed'
  );

  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-r from-white via-softblue-50/60 to-lavender-50/70">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Badge tone="blue" dot>
              Faculty Mentor Desk
            </Badge>
            <h2 className="text-2xl font-bold text-slate-900">
              Welcome, {user?.name || 'Faculty Mentor'}
            </h2>
            <p className="text-sm text-slate-600">
              Review assigned student cases, log timely follow-ups, and escalate to Counselling whenever needed.
            </p>
          </div>
          <Link to="/mentor/cases">
            <Button leftIcon={FolderKanban}>Open Case Workspace</Button>
          </Link>
        </div>
      </Card>

      {error && <ErrorMessage message={error} onRetry={loadData} />}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card hoverable>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Pending Open Cases</span>
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">{pendingCases.length}</p>
            <p className="text-xs text-slate-500 mt-1">Awaiting initial mentor response</p>
          </Card>

          <Card hoverable>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Active Assigned Cases</span>
              <FolderKanban className="h-4 w-4 text-lavender-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">{activeCases.length}</p>
            <p className="text-xs text-slate-500 mt-1">{cases.length} total assigned</p>
          </Card>

          <Card hoverable>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Upcoming Appointments</span>
              <CalendarClock className="h-4 w-4 text-softblue-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">{upcomingAppts.length}</p>
            <p className="text-xs text-slate-500 mt-1">Scheduled or requested</p>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-8">
          <CardHeader
            title="Active Cases & Concern Summaries"
            subtitle="Cases assigned directly to you"
            action={
              <Link to="/mentor/cases">
                <Button size="sm" variant="outline">
                  Manage All
                </Button>
              </Link>
            }
          />
          {loading ? (
            <SkeletonCard lines={4} />
          ) : activeCases.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No active assigned cases"
              description="New student requests routed to you will appear here."
            />
          ) : (
            <div className="space-y-3">
              {activeCases.slice(0, 5).map((c) => {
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
                      <div className="flex items-center gap-1.5">
                        <Badge tone={uMeta.tone}>{uMeta.label}</Badge>
                        <Badge tone={sMeta.tone} dot>
                          {sMeta.label}
                        </Badge>
                      </div>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">{c.title}</p>
                    <p className="text-xs text-slate-600">
                      {c.aiSummary?.status === 'generated' ? (
                        <span className="inline-flex items-center gap-1">
                          <Sparkles className="h-3 w-3 text-lavender-600" />
                          {c.aiSummary.summaryText}
                        </span>
                      ) : (
                        `${formatCategory(c.category)} • Opened ${formatDateTime(c.createdAt)}`
                      )}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader
            title="Upcoming Appointments"
            action={
              <Link to="/mentor/appointments">
                <Button size="sm" variant="ghost">
                  View All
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
                  <p className="font-semibold text-slate-900">{a.purpose}</p>
                  <p className="text-slate-600">{a.studentId?.name || 'Student'}</p>
                  <p className="text-slate-500">{formatDateTime(a.scheduledAt)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
