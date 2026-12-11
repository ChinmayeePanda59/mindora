import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Info, LifeBuoy, ListChecks, UserCheck } from 'lucide-react';
import { Badge } from '../common/Badge.jsx';
import { Button } from '../common/Button.jsx';

export function EarlyWarningBanner({ earlyWarning, compact = false }) {
  if (!earlyWarning || earlyWarning.status === 'no_data') return null;

  const alerts = earlyWarning.alerts || [];
  const hasAlerts = alerts.length > 0;
  const isElevated = earlyWarning.status === 'elevated';

  if (!hasAlerts && compact) {
    return null;
  }

  if (!hasAlerts) {
    return (
      <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-5 space-y-2">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs sm:text-sm text-slate-700">
            <p className="font-semibold text-slate-900">Your check-ins look steady against your baseline</p>
            <p>
              {earlyWarning.baselineReady
                ? `Recent stress avg (${earlyWarning.recentWindow?.stressAvg}/10) is aligned with your earlier personal baseline (${earlyWarning.baseline?.stressAvg}/10).`
                : 'Keep checking in regularly—your personal baseline calibrates after 6 or more check-ins.'}
            </p>
            <p className="text-[11px] text-slate-500 pt-0.5">{earlyWarning.disclaimer}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border p-5 space-y-4 ${
        isElevated
          ? 'border-rose-200 bg-gradient-to-br from-rose-50/80 via-white to-lavender-50/60'
          : 'border-amber-200 bg-gradient-to-br from-amber-50/80 via-white to-lavender-50/60'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
              isElevated ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-semibold text-slate-900">
              Early Wellbeing Pattern Detected
            </h4>
            <p className="text-xs text-slate-600">
              Compared transparently against your own check-in history—never a diagnosis.
            </p>
          </div>
        </div>
        <Badge tone={isElevated ? 'rose' : 'amber'} dot>
          {isElevated ? 'Elevated Stress Signal' : 'Attention Suggested'}
        </Badge>
      </div>

      {/* Personal baseline vs recent comparison */}
      {earlyWarning.recentWindow && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-white/90 border border-lavender-100 p-3">
            <span className="text-slate-500 block">Your Earlier Baseline</span>
            <span className="font-semibold text-slate-900 mt-0.5 block">
              {earlyWarning.baselineReady
                ? `Stress ${earlyWarning.baseline?.stressAvg}/10 • Mood ${earlyWarning.baseline?.moodAvg}/10 (${earlyWarning.baseline?.checkInCount} entries)`
                : 'Still calibrating (needs 6+ check-ins)'}
            </span>
          </div>
          <div className="rounded-xl bg-white/90 border border-lavender-100 p-3">
            <span className="text-slate-500 block">Recent Check-Ins</span>
            <span className="font-semibold text-slate-900 mt-0.5 block">
              Stress {earlyWarning.recentWindow.stressAvg}/10 • Mood {earlyWarning.recentWindow.moodAvg}/10 ({earlyWarning.recentWindow.checkInCount} entries)
            </span>
          </div>
        </div>
      )}

      {/* Explainable rule triggers */}
      <div className="space-y-2.5">
        {(compact ? alerts.slice(0, 1) : alerts).map((alert) => (
          <div
            key={alert.ruleId}
            className="rounded-xl bg-white/95 border border-lavender-100 p-3.5 space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs sm:text-sm font-semibold text-slate-900">{alert.title}</p>
              <Badge tone={alert.severity === 'elevated' ? 'rose' : 'amber'}>
                {alert.severity}
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-slate-700">{alert.explanation}</p>
          </div>
        ))}
      </div>

      {/* Friendly support offer */}
      <div className="rounded-xl bg-lavender-50/80 border border-lavender-200/80 p-3.5 space-y-2.5">
        <p className="text-xs sm:text-sm font-semibold text-slate-900">
          Would you like support with what&apos;s been building up?
        </p>
        <div className="flex flex-wrap gap-2">
          <Link to="/student/support?path=mentor">
            <Button size="sm" variant="primary" leftIcon={UserCheck}>
              Connect with My Faculty Mentor
            </Button>
          </Link>
          <Link to="/student/support?path=counsellor">
            <Button size="sm" variant="secondary" leftIcon={LifeBuoy}>
              Talk to a Campus Counsellor
            </Button>
          </Link>
          <Link to="/student/action-plans">
            <Button size="sm" variant="outline" leftIcon={ListChecks}>
              Build Self-Care Plan
            </Button>
          </Link>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
        <Info className="h-3.5 w-3.5 text-lavender-600 shrink-0" />
        <span>{earlyWarning.disclaimer}</span>
      </p>
    </div>
  );
}
