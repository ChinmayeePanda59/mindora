import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  Flame,
  HeartPulse,
  LifeBuoy,
  ListChecks,
  Smile,
  Sparkles,
  User as UserIcon,
  UserCheck,
} from 'lucide-react';
import { Card, CardHeader } from '../../components/common/Card.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { SkeletonCard } from '../../components/common/LoadingState.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { WellbeingTrendChart } from '../../components/charts/WellbeingTrendChart.jsx';
import { HelpNowModal } from '../../components/support/HelpNowModal.jsx';
import { EarlyWarningBanner } from '../../components/support/EarlyWarningBanner.jsx';
import { wellbeingApi } from '../../api/wellbeingApi.js';
import { supportApi } from '../../api/supportApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { formatDateTime } from '../../utils/formatters.js';

export function StudentOverviewPage() {
  const { user } = useAuth();
  const { pushSystemAlert } = useNotifications();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [trendsData, setTrendsData] = useState(null);
  const [earlyWarning, setEarlyWarning] = useState(null);
  const [plans, setPlans] = useState([]);
  const [cases, setCases] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [helpOpen, setHelpOpen] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [trendRes, planRes, caseRes, apptRes, staffRes] = await Promise.all([
        wellbeingApi.getTrends({ days: 30 }),
        wellbeingApi.getActionPlans(),
        supportApi.listCases(),
        supportApi.listAppointments(),
        supportApi.getStaffOptions().catch(() => ({ staff: [] })),
      ]);

      setTrendsData(trendRes.trends);
      setEarlyWarning(trendRes.earlyWarning);
      setPlans(planRes.plans || []);
      setCases(caseRes.cases || []);
      setAppointments(apptRes.appointments || []);
      setMentors((staffRes.staff || []).filter((s) => s.role === 'mentor'));

      for (const alert of trendRes.earlyWarning?.alerts || []) {
        pushSystemAlert({
          id: `ew-${alert.ruleId}-${trendRes.trends?.totalCheckIns || 0}`,
          title: alert.title,
          message: alert.explanation,
        });
      }
    } catch (err) {
      setError(err?.message || 'Could not load your wellbeing overview.');
    } finally {
      setLoading(false);
    }
  }, [pushSystemAlert]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const activePlan = plans.find((p) => p.status === 'active') || plans[0];
  const openCasesCount = cases.filter((c) => c.status !== 'resolved').length;
  const upcomingAppt = appointments.find(
    (a) => a.status !== 'cancelled' && a.status !== 'completed'
  );

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <Card className="bg-gradient-to-r from-white via-lavender-50/70 to-softblue-50/70">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <Badge tone="lavender" dot>
              Student Wellbeing Space
            </Badge>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              Welcome back, {user?.name?.split(' ')[0] || 'Student'}
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Your voice matters. Your support shouldn&apos;t stop at asking. Check in gently, track
              your patterns, or connect with campus support anytime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link to="/student/checkin">
              <Button variant="primary" leftIcon={HeartPulse}>
                Log Today&apos;s Check-In
              </Button>
            </Link>
            <Button variant="danger" leftIcon={LifeBuoy} onClick={() => setHelpOpen(true)}>
              I Need Help Now
            </Button>
          </div>
        </div>
      </Card>

      {error && <ErrorMessage title="Overview error" message={error} onRetry={loadOverview} />}

      {/* Early Warning Notifications */}
      {!loading && <EarlyWarningBanner earlyWarning={earlyWarning} compact />}

      {/* KPI Row */}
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
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Check-In Streak</span>
              <Flame className="h-4.5 w-4.5 text-lavender-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">
              {trendsData?.streakDays ?? 0} day{(trendsData?.streakDays ?? 0) === 1 ? '' : 's'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {trendsData?.totalCheckIns ?? 0} check-in(s) in last 30 days
            </p>
          </Card>

          <Card hoverable>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Average Mood</span>
              <Smile className="h-4.5 w-4.5 text-lavender-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">
              {trendsData?.averages?.mood != null ? `${trendsData.averages.mood} / 10` : '—'}
            </p>
            <p className="text-xs text-slate-500 mt-1">Self-reported 30-day average</p>
          </Card>

          <Card hoverable>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Average Stress</span>
              <HeartPulse className="h-4.5 w-4.5 text-softblue-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">
              {trendsData?.averages?.stress != null ? `${trendsData.averages.stress} / 10` : '—'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Trend: {trendsData?.recentVsPrevious?.trendDirection?.replace('_', ' ') || '—'}
            </p>
          </Card>

          <Card hoverable>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Active Support Cases</span>
              <LifeBuoy className="h-4.5 w-4.5 text-lavender-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">{openCasesCount}</p>
            <p className="text-xs text-slate-500 mt-1">{cases.length} total request(s) submitted</p>
          </Card>
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-8">
          <CardHeader
            title="Personal Mood & Stress Trends"
            subtitle="30-day history computed from your check-ins"
            action={
              <Link to="/student/trends">
                <Button variant="outline" size="sm">
                  Full Trends
                </Button>
              </Link>
            }
          />
          <WellbeingTrendChart series={trendsData?.series || []} />
        </Card>

        <div className="lg:col-span-4 space-y-6">
          {/* Active Action Plan */}
          <Card>
            <CardHeader
              title="Personal Action Plan"
              subtitle={activePlan ? activePlan.focusArea : 'Self-care steps'}
              action={
                <Link to="/student/action-plans">
                  <Button variant="ghost" size="sm" leftIcon={ListChecks}>
                    Open
                  </Button>
                </Link>
              }
            />
            {activePlan ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 truncate">{activePlan.title}</p>
                  {activePlan.aiGenerated && (
                    <Badge tone="lavender">
                      <Sparkles className="h-3 w-3" />
                      AI
                    </Badge>
                  )}
                </div>
                <ul className="space-y-1.5">
                  {activePlan.steps.slice(0, 3).map((step) => (
                    <li key={step._id} className="text-xs text-slate-600 flex items-start gap-2">
                      <span
                        className={`mt-1 h-2 w-2 rounded-full shrink-0 ${
                          step.completed ? 'bg-emerald-500' : 'bg-lavender-400'
                        }`}
                      />
                      <span className={step.completed ? 'line-through text-slate-400' : ''}>
                        {step.text}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                No action plans yet. Create one manually or generate suggestions with Gemini.
              </p>
            )}
          </Card>

          {/* Upcoming Appointment */}
          <Card>
            <CardHeader
              title="Next Appointment"
              action={
                <Link to="/student/appointments">
                  <Button variant="ghost" size="sm" leftIcon={CalendarClock}>
                    Manage
                  </Button>
                </Link>
              }
            />
            {upcomingAppt ? (
              <div className="space-y-1.5 text-xs text-slate-600">
                <p className="text-sm font-semibold text-slate-900">{upcomingAppt.purpose}</p>
                <p>{formatDateTime(upcomingAppt.scheduledAt)}</p>
                <Badge tone="blue">{upcomingAppt.status}</Badge>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No upcoming sessions scheduled.</p>
            )}
          </Card>

          {/* Faculty Mentorship Card */}
          <Card className="bg-gradient-to-br from-white to-softblue-50/60">
            <CardHeader
              title="Faculty Mentorship"
              subtitle="Confidential academic & early support"
              action={
                <Link to="/student/support?path=mentor">
                  <Button variant="secondary" size="sm" leftIcon={UserCheck}>
                    Connect
                  </Button>
                </Link>
              }
            />
            {(() => {
              const mentorCase = cases.find((c) => c.requestedPath === 'mentor');
              const featuredMentor = mentorCase?.assignedTo || mentors[0];
              if (featuredMentor) {
                return (
                  <div className="space-y-1.5 text-xs text-slate-600">
                    <p className="text-sm font-semibold text-slate-900">{featuredMentor.name}</p>
                    <p>
                      Faculty Mentor
                      {featuredMentor.department ? ` • ${featuredMentor.department}` : ''}
                      {featuredMentor.specialization ? ` • ${featuredMentor.specialization}` : ''}
                    </p>
                    {mentorCase && (
                      <Badge tone="lavender">
                        Case {mentorCase.caseCode}: {mentorCase.status?.replace('_', ' ')}
                      </Badge>
                    )}
                  </div>
                );
              }
              return (
                <p className="text-xs text-slate-500">
                  Request a faculty mentor conversation anytime—you decide what check-in details to share.
                </p>
              );
            })()}
          </Card>

          {/* Personal Profile Card */}
          <Card>
            <CardHeader title="Personal Profile" />
            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <UserIcon className="h-4 w-4 text-lavender-600" />
                <span>{user?.name}</span>
              </div>
              <p>Email: {user?.email}</p>
              <p>Department: {user?.department || 'Not specified'}</p>
              <p>Year of Study: {user?.yearOfStudy || 'Not specified'}</p>
            </div>
          </Card>
        </div>
      </div>

      <HelpNowModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} onCaseCreated={loadOverview} />
    </div>
  );
}
