import { useCallback, useEffect, useState } from 'react';
import { Card, CardHeader } from '../../components/common/Card.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { SelectField } from '../../components/common/FormInputs.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { SkeletonCard } from '../../components/common/LoadingState.jsx';
import {
  AggregateWellbeingChart,
  CategoryDistributionChart,
  MonthlyTrendsChart,
} from '../../components/charts/AdminAnalyticsCharts.jsx';
import { adminApi } from '../../api/adminApi.js';
import { formatCategory } from '../../utils/formatters.js';

export function AdminAnalyticsPage() {
  const [months, setMonths] = useState('6');
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.getAnalytics({ months: Number(months) });
      setAnalytics(res.analytics);
    } catch (err) {
      setError(err?.message || 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [months]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Aggregated Campus Analytics"
          subtitle="All figures enforce k-anonymity small-group suppression"
          action={
            <div className="w-40">
              <SelectField
                id="admin-months"
                value={months}
                onChange={(e) => setMonths(e.target.value)}
                options={[
                  { value: '3', label: 'Last 3 months' },
                  { value: '6', label: 'Last 6 months' },
                  { value: '12', label: 'Last 12 months' },
                ]}
              />
            </div>
          }
        />

        {error && <ErrorMessage message={error} onRetry={loadData} className="mb-4" />}

        {loading ? (
          <SkeletonCard lines={5} />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h4 className="text-sm font-semibold text-slate-800 mb-3">Monthly Support Volume</h4>
                <MonthlyTrendsChart trends={analytics?.monthlySupportTrends || []} />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-slate-800 mb-3">Concern Categories</h4>
                <CategoryDistributionChart categories={analytics?.casesByConcernCategory || []} />
              </div>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-slate-800 mb-3">
                Aggregate Campus Wellbeing Trends
              </h4>
              <AggregateWellbeingChart trends={analytics?.aggregateWellbeingTrends || []} />
            </div>
          </div>
        )}
      </Card>

      {!loading && analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader title="Category Breakdown Table" />
            <div className="divide-y divide-lavender-100 text-xs sm:text-sm">
              {(analytics.casesByConcernCategory || []).length === 0 ? (
                <p className="text-slate-500 py-3">No category data yet.</p>
              ) : (
                analytics.casesByConcernCategory.map((row) => (
                  <div key={row.category} className="py-2.5 flex items-center justify-between">
                    <span className="font-medium text-slate-800">
                      {formatCategory(row.category)}
                    </span>
                    <Badge tone={row.suppressed ? 'slate' : 'lavender'}>{row.displayLabel}</Badge>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Monthly Trend Table" />
            <div className="divide-y divide-lavender-100 text-xs sm:text-sm">
              {(analytics.monthlySupportTrends || []).length === 0 ? (
                <p className="text-slate-500 py-3">No monthly trend data yet.</p>
              ) : (
                analytics.monthlySupportTrends.map((row) => (
                  <div key={row.month} className="py-2.5 flex items-center justify-between">
                    <span className="font-medium text-slate-800">{row.month}</span>
                    <div className="flex items-center gap-2">
                      <Badge tone={row.suppressed ? 'slate' : 'blue'}>
                        Total: {row.displayLabel}
                      </Badge>
                      <Badge tone={row.resolvedCases === null ? 'slate' : 'emerald'}>
                        Resolved: {row.resolvedCases === null ? 'Suppressed' : row.resolvedCases}
                      </Badge>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
