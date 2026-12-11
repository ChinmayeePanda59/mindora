import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  FolderKanban,
  Lock,
  RefreshCw,
  Timer,
  Users,
} from 'lucide-react';
import { Card, CardHeader } from '../../components/common/Card.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { SkeletonCard } from '../../components/common/LoadingState.jsx';
import {
  AggregateWellbeingChart,
  CategoryDistributionChart,
  MonthlyTrendsChart,
} from '../../components/charts/AdminAnalyticsCharts.jsx';
import { adminApi } from '../../api/adminApi.js';
import { formatCategory } from '../../utils/formatters.js';

export function AdminOverviewPage() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.getAnalytics({ months: 6 });
      setAnalytics(res.analytics);
    } catch (err) {
      setError(err?.message || 'Unable to load campus analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const overview = analytics?.overview || {};
  const responseMetrics = analytics?.responseMetrics || {};
  const followUpMetrics = analytics?.followUpMetrics || {};
  const participation = analytics?.checkInParticipation || {};
  const escalationStats = analytics?.escalationStatistics || {};

  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-r from-white via-lavender-50/60 to-softblue-50/70">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Badge tone="blue">
              <Lock className="h-3 w-3" />
              Privacy-Protected Early Warning Insights
            </Badge>
            <h2 className="text-2xl font-bold text-slate-900">Campus Wellbeing Overview</h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              {analytics?.privacy?.note ||
                'Only aggregated institutional metrics are displayed. Small groups (< 5) are automatically suppressed.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={loadAnalytics} leftIcon={RefreshCw}>
              Refresh
            </Button>
            <Link to="/admin/analytics">
              <Button size="sm" leftIcon={BarChart3}>
                Detailed Charts
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      {error && <ErrorMessage message={error} onRetry={loadAnalytics} />}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : (
        <>
          {/* Primary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card hoverable>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Check-In Participation (30d)</span>
                <Activity className="h-4 w-4 text-lavender-600" />
              </div>
              <p className="text-xl font-bold text-slate-900 mt-2">
                {participation.suppressed
                  ? '< 5 (Suppressed)'
                  : participation.participationRatePercent != null
                    ? `${participation.participationRatePercent}%`
                    : '—'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {participation.displayLabel || '0 student(s)'} of{' '}
                {overview.totalRegisteredStudents ?? 0} registered
              </p>
            </Card>

            <Card hoverable>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Total Support Cases</span>
                <FolderKanban className="h-4 w-4 text-softblue-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">
                {overview.totalSupportCases ?? 0}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {overview.pendingCases ?? 0} pending • {overview.inProgressCases ?? 0} active •{' '}
                {overview.resolvedCases ?? 0} resolved
              </p>
            </Card>

            <Card hoverable>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Avg First Response Time</span>
                <Timer className="h-4 w-4 text-lavender-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">
                {responseMetrics.averageFirstResponseTimeHours != null
                  ? `${responseMetrics.averageFirstResponseTimeHours} hrs`
                  : '—'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Across {responseMetrics.respondedCaseCount ?? 0} responded case(s)
              </p>
            </Card>

            <Card hoverable>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Follow-Up Completion Rate</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">
                {followUpMetrics.followUpCompletionRatePercent != null
                  ? `${followUpMetrics.followUpCompletionRatePercent}%`
                  : '—'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {followUpMetrics.totalFollowUps ?? 0} follow-ups across{' '}
                {followUpMetrics.casesWithFollowUps ?? 0} case(s)
              </p>
            </Card>
          </div>

          {/* Status & Escalation Breakdown Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card padding="p-4" className="border-lavender-100 bg-lavender-50/40">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-lavender-900">Registered Students</span>
                <Users className="h-4 w-4 text-lavender-600" />
              </div>
              <p className="text-xl font-bold text-slate-900 mt-1">
                {overview.totalRegisteredStudents ?? 0}
              </p>
            </Card>
            <Card padding="p-4" className="border-amber-100 bg-amber-50/40">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-amber-900">Pending (Open)</span>
                <Clock className="h-4 w-4 text-amber-600" />
              </div>
              <p className="text-xl font-bold text-slate-900 mt-1">{overview.pendingCases ?? 0}</p>
            </Card>
            <Card padding="p-4" className="border-softblue-100 bg-softblue-50/40">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-softblue-800">Active / In Progress</span>
                <FolderKanban className="h-4 w-4 text-softblue-600" />
              </div>
              <p className="text-xl font-bold text-slate-900 mt-1">
                {overview.inProgressCases ?? 0}
              </p>
            </Card>
            <Card padding="p-4" className="border-rose-100 bg-rose-50/40">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-rose-900">Escalated Cases</span>
                <AlertTriangle className="h-4 w-4 text-rose-600" />
              </div>
              <p className="text-xl font-bold text-slate-900 mt-1">
                {escalationStats.suppressed
                  ? '< 5 (suppressed)'
                  : escalationStats.totalEverEscalated ?? 0}
              </p>
              <div className="flex flex-wrap gap-1 mt-1">
                {(escalationStats.breakdown || []).map((b) => (
                  <Badge key={b.type} tone={b.suppressed ? 'slate' : 'rose'}>
                    {b.type === 'auto_48h' ? '48h Auto' : 'Manual'}: {b.displayLabel}
                  </Badge>
                ))}
              </div>
            </Card>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-6">
              <CardHeader
                title="Monthly Support Trends"
                subtitle="6-month aggregated volume (small groups suppressed)"
              />
              <MonthlyTrendsChart trends={analytics?.monthlySupportTrends || []} />
            </Card>

            <Card className="lg:col-span-6">
              <CardHeader
                title="Concern Category Distribution"
                subtitle="Anonymized counts by category"
              />
              <CategoryDistributionChart categories={analytics?.casesByConcernCategory || []} />
              {(analytics?.casesByConcernCategory || []).some((c) => c.suppressed) && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {analytics.casesByConcernCategory
                    .filter((c) => c.suppressed)
                    .map((c) => (
                      <Badge key={c.category} tone="slate">
                        {formatCategory(c.category)}: {c.displayLabel}
                      </Badge>
                    ))}
                </div>
              )}
            </Card>

            <Card className="lg:col-span-12">
              <CardHeader
                title="Aggregate Campus Wellbeing Trends"
                subtitle="Monthly anonymized average mood and stress across participating students (suppressed when < 5 students)"
              />
              <AggregateWellbeingChart trends={analytics?.aggregateWellbeingTrends || []} />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
