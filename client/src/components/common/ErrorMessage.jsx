import { AlertCircle, RefreshCw, X } from 'lucide-react';
import { Button } from './Button.jsx';

export function ErrorMessage({
  title = 'Something went wrong',
  message,
  onRetry,
  onDismiss,
  className = '',
}) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className={`rounded-2xl border border-rose-200 bg-rose-50/85 px-4 py-3.5 text-rose-900 flex items-start justify-between gap-3 ${className}`}
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs sm:text-sm text-rose-800">{message}</p>
          {onRetry && (
            <div className="pt-1">
              <Button variant="outline" size="sm" onClick={onRetry} leftIcon={RefreshCw}>
                Try again
              </Button>
            </div>
          )}
        </div>
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="p-1 rounded-lg text-rose-600 hover:bg-rose-100 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
