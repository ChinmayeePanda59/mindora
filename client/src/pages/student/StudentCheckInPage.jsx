import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartPulse, Lock, TrendingUp } from 'lucide-react';
import { Card, CardHeader } from '../../components/common/Card.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { InputField, SelectField, TextAreaField } from '../../components/common/FormInputs.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { SkeletonCard } from '../../components/common/LoadingState.jsx';
import { wellbeingApi } from '../../api/wellbeingApi.js';
import { useNotifications } from '../../context/NotificationContext.jsx';
import {
  CHECKIN_CATEGORY_OPTIONS,
  formatCategory,
  formatDate,
} from '../../utils/formatters.js';

const MOOD_EMOJIS = [
  { score: 2, emoji: '😢', label: 'Very Low', hint: 'Struggling' },
  { score: 4, emoji: '😟', label: 'Low', hint: 'Heavy day' },
  { score: 6, emoji: '😐', label: 'Okay', hint: 'Getting by' },
  { score: 8, emoji: '🙂', label: 'Good', hint: 'Balanced' },
  { score: 10, emoji: '😄', label: 'Great', hint: 'Energized' },
];

function getMoodEmojiForScore(score) {
  const num = Number(score) || 6;
  if (num <= 2) return '😢';
  if (num <= 4) return '😟';
  if (num <= 6) return '😐';
  if (num <= 8) return '🙂';
  return '😄';
}

export function StudentCheckInPage() {
  const { notify } = useNotifications();
  const [checkIns, setCheckIns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    moodScore: 8,
    stressScore: 4,
    concernCategory: 'none',
    sleepHours: '7',
    energyLevel: '6',
    tagsInput: '',
    reflectionNote: '',
    personalPlanStep: '',
  });

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await wellbeingApi.getCheckIns({ days: 30, limit: 30 });
      setCheckIns(data.checkIns || []);
    } catch (err) {
      setError(err?.message || 'Could not load check-in history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleSelectEmoji = (score) => {
    setForm((prev) => ({ ...prev, moodScore: score }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const tags = form.tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8);

      await wellbeingApi.submitCheckIn({
        moodScore: Number(form.moodScore),
        stressScore: Number(form.stressScore),
        concernCategory: form.concernCategory,
        sleepHours: form.sleepHours === '' ? null : Number(form.sleepHours),
        energyLevel: form.energyLevel === '' ? null : Number(form.energyLevel),
        tags,
        reflectionNote: form.reflectionNote.trim(),
      });

      if (form.personalPlanStep.trim()) {
        await wellbeingApi.createActionPlan({
          title: `Personal Step (${new Date().toISOString().slice(0, 10)})`,
          focusArea:
            form.concernCategory !== 'none'
              ? formatCategory(form.concernCategory)
              : 'Daily Self-Care',
          steps: [form.personalPlanStep.trim()],
        });
      }

      notify({
        type: 'success',
        title: 'Daily check-in saved',
        message: form.personalPlanStep.trim()
          ? 'Your check-in and personal action step were saved.'
          : 'Your trends and early wellbeing checks have been updated.',
      });
      setForm((prev) => ({
        ...prev,
        tagsInput: '',
        reflectionNote: '',
        personalPlanStep: '',
      }));
      await loadHistory();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Check-in failed',
        message: err?.message || 'Unable to save check-in.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const closestEmojiScore = MOOD_EMOJIS.reduce((prev, curr) =>
    Math.abs(curr.score - Number(form.moodScore)) < Math.abs(prev.score - Number(form.moodScore))
      ? curr
      : prev
  ).score;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Daily Check-In Form */}
      <Card className="lg:col-span-5">
        <CardHeader
          title="Daily Wellbeing Check-In"
          subtitle="Select how you're feeling today. Private notes stay strictly yours."
          action={
            <Badge tone="lavender">
              <Lock className="h-3 w-3" />
              Private
            </Badge>
          }
        />

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Interactive Emoji Mood Selector */}
          <div className="space-y-2">
            <div className="flex justify-between text-sm font-medium text-slate-700">
              <span>How is your mood today?</span>
              <span className="text-lavender-700 font-semibold">
                {getMoodEmojiForScore(form.moodScore)} {form.moodScore} / 10
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2" role="group" aria-label="Select mood emoji">
              {MOOD_EMOJIS.map((item) => {
                const isSelected = closestEmojiScore === item.score;
                return (
                  <button
                    key={item.score}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectEmoji(item.score)}
                    className={`rounded-2xl border py-2.5 px-1 flex flex-col items-center justify-center gap-1 transition-all ${
                      isSelected
                        ? 'border-lavender-600 bg-lavender-50 ring-2 ring-lavender-300 shadow-xs scale-[1.02]'
                        : 'border-lavender-100 bg-white hover:bg-lavender-50/50'
                    }`}
                  >
                    <span className="text-2xl leading-none" aria-hidden="true">
                      {item.emoji}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-800">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <input
              id="mood-range"
              aria-label="Fine-tune mood score"
              type="range"
              min="1"
              max="10"
              value={form.moodScore}
              onChange={(e) => setForm((p) => ({ ...p, moodScore: Number(e.target.value) }))}
              className="w-full accent-lavender-600"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-sm font-medium text-slate-700">
              <label htmlFor="stress-range">Stress Level</label>
              <span className="text-softblue-700 font-semibold">{form.stressScore} / 10</span>
            </div>
            <input
              id="stress-range"
              type="range"
              min="1"
              max="10"
              value={form.stressScore}
              onChange={(e) => setForm((p) => ({ ...p, stressScore: Number(e.target.value) }))}
              className="w-full accent-softblue-600"
            />
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>1 (Calm)</span>
              <span>5 (Moderate)</span>
              <span>10 (Overwhelmed)</span>
            </div>
          </div>

          <SelectField
            id="checkin-category"
            label="Primary concern area"
            value={form.concernCategory}
            onChange={(e) => setForm((p) => ({ ...p, concernCategory: e.target.value }))}
            options={CHECKIN_CATEGORY_OPTIONS}
          />

          <div className="grid grid-cols-2 gap-3">
            <InputField
              id="checkin-sleep"
              label="Sleep (hours)"
              type="number"
              min="0"
              max="24"
              step="0.5"
              value={form.sleepHours}
              onChange={(e) => setForm((p) => ({ ...p, sleepHours: e.target.value }))}
            />
            <InputField
              id="checkin-energy"
              label="Energy (1-10)"
              type="number"
              min="1"
              max="10"
              value={form.energyLevel}
              onChange={(e) => setForm((p) => ({ ...p, energyLevel: e.target.value }))}
            />
          </div>

          <InputField
            id="checkin-tags"
            label="Context tags (comma separated)"
            placeholder="exams, deadlines, rested"
            value={form.tagsInput}
            onChange={(e) => setForm((p) => ({ ...p, tagsInput: e.target.value }))}
          />

          <TextAreaField
            id="checkin-note"
            label="Personal reflection note (optional)"
            hint="Stored privately for your own history; never visible to mentors, counsellors, or admins."
            placeholder="Write anything on your mind today..."
            rows={3}
            value={form.reflectionNote}
            onChange={(e) => setForm((p) => ({ ...p, reflectionNote: e.target.value }))}
          />

          <InputField
            id="checkin-personal-step"
            label="Save one personal action step (optional)"
            hint="Adds directly to your personal action plans."
            placeholder="e.g., Take a 20-minute screen-free walk tonight"
            value={form.personalPlanStep}
            onChange={(e) => setForm((p) => ({ ...p, personalPlanStep: e.target.value }))}
          />

          <Button type="submit" loading={submitting} leftIcon={HeartPulse} className="w-full">
            Save Daily Check-In
          </Button>
        </form>
      </Card>

      {/* Check-In History */}
      <Card className="lg:col-span-7">
        <CardHeader
          title="My Check-In History"
          subtitle="Your self-reported entries from the last 30 days"
          action={
            <Link to="/student/trends">
              <Button size="sm" variant="outline" leftIcon={TrendingUp}>
                View Trends &amp; Early Warnings
              </Button>
            </Link>
          }
        />

        {error && <ErrorMessage message={error} onRetry={loadHistory} className="mb-4" />}

        {loading ? (
          <div className="space-y-3">
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
        ) : checkIns.length === 0 ? (
          <EmptyState
            icon={HeartPulse}
            title="No check-ins recorded yet"
            description="Select an emoji mood and submit your first check-in on the left to start tracking your personal baseline."
          />
        ) : (
          <div className="space-y-3 max-h-[680px] overflow-y-auto pr-1">
            {checkIns.map((entry) => (
              <div
                key={entry._id}
                className="rounded-2xl border border-lavender-100 bg-surface-canvas/70 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 flex items-center gap-2">
                    <span className="text-lg leading-none" aria-hidden="true">
                      {getMoodEmojiForScore(entry.moodScore)}
                    </span>
                    <span>{formatDate(entry.checkInDate)}</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="lavender">Mood {entry.moodScore}/10</Badge>
                    <Badge tone={entry.stressScore >= 7 ? 'rose' : 'blue'}>
                      Stress {entry.stressScore}/10
                    </Badge>
                    {entry.concernCategory && entry.concernCategory !== 'none' && (
                      <Badge tone="slate">{formatCategory(entry.concernCategory)}</Badge>
                    )}
                  </div>
                </div>

                {(entry.sleepHours != null || entry.energyLevel != null || entry.tags?.length > 0) && (
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-500">
                    {entry.sleepHours != null && <span>Sleep: {entry.sleepHours}h</span>}
                    {entry.energyLevel != null && <span>Energy: {entry.energyLevel}/10</span>}
                    {entry.tags?.map((t) => (
                      <span key={t} className="px-2 py-0.5 rounded-full bg-white border border-lavender-100">
                        #{t}
                      </span>
                    ))}
                  </div>
                )}

                {entry.reflectionNote && (
                  <p className="text-xs text-slate-700 bg-white rounded-xl p-3 border border-lavender-100/80">
                    {entry.reflectionNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
