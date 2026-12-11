import { CheckCircle2, Clock } from 'lucide-react';
import { formatDateTime } from '../../utils/formatters.js';

export function CaseWorkflowTimeline({ supportCase, followUpsCount = 0 }) {
  if (!supportCase) return null;

  const isEscalated =
    supportCase.status === 'escalated' || (supportCase.escalationHistory?.length || 0) > 0;

  const steps = [
    {
      label: 'Request & Consent',
      done: Boolean(supportCase.createdAt),
      detail: supportCase.consentRecordedAt
        ? `Consent logged • ${formatDateTime(supportCase.consentRecordedAt)}`
        : `Submitted • ${formatDateTime(supportCase.createdAt)}`,
    },
    {
      label: 'Human Assignment',
      done: Boolean(supportCase.assignedTo),
      detail: supportCase.assignedTo?.name
        ? `${supportCase.assignedTo.name} (${supportCase.assignedRole || supportCase.requestedPath})`
        : `Pending ${supportCase.requestedPath} intake`,
    },
    {
      label: 'Staff Response',
      done: Boolean(supportCase.firstRespondedAt),
      detail: supportCase.firstRespondedAt
        ? `Responded • ${formatDateTime(supportCase.firstRespondedAt)}`
        : supportCase.autoEscalated48h
          ? 'Auto-escalated after 48h'
          : 'Awaiting first response',
    },
    {
      label: isEscalated ? 'Follow-Up & Escalation' : 'Follow-Up',
      done: followUpsCount > 0 || isEscalated,
      detail:
        followUpsCount > 0
          ? `${followUpsCount} follow-up(s) recorded`
          : isEscalated
            ? 'Escalated to Campus Counselling'
            : 'Pending follow-up',
    },
    {
      label: 'Feedback & Resolution',
      done: Boolean(supportCase.resolvedAt) || Boolean(supportCase.studentFeedback?.submittedAt),
      detail: supportCase.resolvedAt
        ? `Resolved • ${formatDateTime(supportCase.resolvedAt)}`
        : supportCase.studentFeedback?.submittedAt
          ? 'Feedback logged • Case kept open'
          : 'Unresolved (active care)',
    },
  ];

  return (
    <div className="rounded-2xl border border-lavender-100 bg-white p-3.5 space-y-2.5">
      <p className="text-xs font-semibold text-slate-800">Support Workflow Progress</p>
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
        {steps.map((step, idx) => (
          <div
            key={step.label}
            className={`rounded-xl border p-2.5 text-[11px] space-y-1 ${
              step.done
                ? 'border-lavender-200 bg-lavender-50/70 text-slate-800'
                : 'border-slate-100 bg-surface-canvas text-slate-500'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              {step.done ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-lavender-600 shrink-0" />
              ) : (
                <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              )}
              <span>
                {idx + 1}. {step.label}
              </span>
            </div>
            <p className="leading-snug">{step.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
