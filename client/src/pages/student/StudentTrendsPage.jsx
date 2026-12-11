import { useCallback, useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Card, CardHeader } from '../../components/common/Card.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { SelectField } from '../../components/common/FormInputs.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { SkeletonCard } from '../../components/common/LoadingState.jsx';
import { WellbeingTrendChart } from '../../components/charts/WellbeingTrendChart.jsx';
import { EarlyWarningBanner } from '../../components/support/EarlyWarningBanner.jsx';
import { wellbeingApi } from '../../api/wellbeingApi.js';
import { formatCategory } from '../../utils/formatters.js';

export function StudentTrendsPage() {
  const [days, setDays] = useState('30');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [trends, setTrends] = useState(null);
  const [earlyWarning, setEarlyWarning] = useState(null);
  const [reflection, setReflection] = useState(null);
  const [reflectionLoading, setReflectionLoading] = useState(false);
  const [reflectionError, setReflectionError] = useState('');

  const loadWeeklyReflection = async () => {
    setReflectionLoading(true);
    setReflectionError('');
    try {
      const res = await wellbeingApi.getWeeklyReflection();
      setReflection(res.reflection);
    } catch (err) {
      setReflectionError(err?.message || 'Unable to generate AI weekly reflection.');
    } finally {
      setReflectionLoading(false);
    }
  };

  const loadTrends = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await wellbeingApi.getTrends({ days: Number(days) });
      setTrends(data.trends);
      setEarlyWarning(data.earlyWarning);
    } catch (err) {
      setError(err?.message || 'Unable to load wellbeing trends.');
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    loadTrends();
  }, [loadTrends]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Personal Wellbeing Trends"
          subtitle="Calculated transparently from your historical check-ins"
          action={
            <div className="w-40">
              <SelectField
                id="trend-days"
                value={days}
                onChange={(e) => setDays(e.target.value)}
                options={[
                  { value: '7', label: 'Last 7 days' },
                  { value: '30', label: 'Last 30 days' },
                  { value: '90', label: 'Last 90 days' },
                ]}
              />
            </div>
          }
        />

        {error && <ErrorMessage message={error} onRetry={loadTrends} className="mb-4" />}

        {loading ? (
          <SkeletonCard lines={5} />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="rounded-2xl bg-lavender-50/70 border border-lavender-100 p-4">
                <p className="text-xs text-slate-500">Avg Mood</p>
                <p className="text-xl font-bold text-slate-900 mt-1">
                  {trends?.averages?.mood != null ? `${trends.averages.mood}/10` : '—'}
                </p>
              </div>
              <div className="rounded-2xl bg-softblue-50/70 border border-softblue-100 p-4">
                <p className="text-xs text-slate-500">Avg Stress</p>
                <p className="text-xl font-bold text-slate-900 mt-1">
                  {trends?.averages?.stress != null ? `${trends.averages.stress}/10` : '—'}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-lavender-100 p-4">
                <p className="text-xs text-slate-500">Avg Sleep</p>
                <p className="text-xl font-bold text-slate-900 mt-1">
                  {trends?.averages?.sleepHours != null ? `${trends.averages.sleepHours}h` : '—'}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-lavender-100 p-4">
                <p className="text-xs text-slate-500">Recent Direction</p>
                <p className="text-sm font-bold text-slate-900 mt-2 capitalize">
                  {trends?.recentVsPrevious?.trendDirection?.replace('_', ' ') || '—'}
                </p>
              </div>
            </div>

            <WellbeingTrendChart series={trends?.series || []} />

            {Object.keys(trends?.categoryCounts || {}).length > 0 && (
              <div className="pt-2">
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Logged Concern Areas in Window
                </p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(trends.categoryCounts).map(([cat, count]) => (
                    <Badge key={cat} tone="lavender">
                      {formatCategory(cat)}: {count}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Early Warning System Card */}
      <Card>
        <CardHeader
          title="Early Warning Reflections"
          subtitle="Transparent rule-based comparison against your own baseline (never diagnostic)"
          action={
            earlyWarning && (
              <Badge
                tone={
                  earlyWarning.status === 'elevated'
                    ? 'rose'
                    : earlyWarning.status === 'attention'
                      ? 'amber'
                      : 'emerald'
                }
                dot
              >
                Status: {earlyWarning.status?.replace('_', ' ')}
              </Badge>
            )
          }
        />

        {loading ? (
          <SkeletonCard lines={3} />
        ) : (
          <EarlyWarningBanner earlyWarning={earlyWarning} />
        )}
      </Card>

      {/* AI Weekly Wellbeing Reflection */}
      <Card className="bg-gradient-to-br from-white to-lavender-50/60">
        <CardHeader
          title="AI Weekly Wellbeing Reflection"
          subtitle="Supportive, non-judgmental summary of your recent check-in patterns (excludes private notes)"
          action={
            <Button
              size="sm"
              variant="primary"
              leftIcon={Sparkles}
              loading={reflectionLoading}
              onClick={loadWeeklyReflection}
            >
              Generate Weekly Reflection
            </Button>
          }
        />

        {reflectionError && (
          <ErrorMessage
            title="AI Weekly Reflection unavailable"
            message={reflectionError}
            onDismiss={() => setReflectionError('')}
            className="mb-3"
          />
        )}

        {reflectionLoading ? (
          <SkeletonCard lines={3} />
        ) : !reflection ? (
          <p className="text-xs sm:text-sm text-slate-600">
            Click <strong>Generate Weekly Reflection</strong> to review positive progress and gentle
            focus areas from your last 14 days of check-ins using Google Gemini.
          </p>
        ) : reflection.status === 'insufficient_data' ? (
          <p className="text-xs sm:text-sm text-slate-600">{reflection.reason}</p>
        ) : (
          <div className="space-y-3 text-xs sm:text-sm text-slate-700">
            <p className="leading-relaxed text-slate-800">{reflection.data?.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {reflection.data?.positiveHighlights?.length > 0 && (
                <div className="rounded-2xl bg-emerald-50/70 border border-emerald-100 p-3.5 space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-900">Positive Progress</p>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                    {reflection.data.positiveHighlights.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {reflection.data?.areasToWatch?.length > 0 && (
                <div className="rounded-2xl bg-softblue-50/70 border border-softblue-100 p-3.5 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-900">Areas to Notice Gently</p>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                    {reflection.data.areasToWatch.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            {reflection.data?.encouragement && (
              <p className="text-xs text-lavender-800 font-medium bg-white rounded-xl p-3 border border-lavender-100">
                {reflection.data.encouragement}
              </p>
            )}
            <p className="text-[11px] text-slate-500">{reflection.disclaimer}</p>
          </div>
        )}
      </Card>
    </div>
  );
}
