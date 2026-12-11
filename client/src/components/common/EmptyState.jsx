import { Sparkles } from 'lucide-react';

export function EmptyState({
  icon: Icon = Sparkles,
  title,
  description,
  action,
  className = '',
}) {
  return (
    <div
      className={`rounded-2xl border border-dashed border-lavender-200 bg-gradient-to-b from-lavender-50/50 to-softblue-50/30 p-8 text-center flex flex-col items-center justify-center gap-3 ${className}`}
    >
      <div className="h-12 w-12 rounded-2xl bg-white border border-lavender-100 shadow-sm flex items-center justify-center text-lavender-600">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <div className="max-w-md space-y-1">
        <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
        {description && <p className="text-xs sm:text-sm text-slate-600">{description}</p>}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
