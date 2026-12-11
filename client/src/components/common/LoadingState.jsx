import { Loader2 } from 'lucide-react';

export function Spinner({ size = 'md', className = '' }) {
  const dims = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-8 w-8' : 'h-6 w-6';
  return <Loader2 className={`animate-spin text-lavender-600 ${dims} ${className}`} aria-hidden="true" />;
}

export function PageLoader({ label = 'Loading your MINDORA workspace...' }) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="h-12 w-12 rounded-2xl bg-lavender-100 flex items-center justify-center shadow-sm">
        <Spinner size="lg" />
      </div>
      <p className="text-sm font-medium text-slate-600">{label}</p>
    </div>
  );
}

export function SkeletonCard({ lines = 3 }) {
  return (
    <div className="rounded-2xl bg-white border border-lavender-100 p-6 shadow-card animate-pulse space-y-3">
      <div className="h-4 w-1/3 bg-lavender-100 rounded-lg" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={`h-3 bg-softblue-50 rounded-lg ${idx === lines - 1 ? 'w-2/3' : 'w-full'}`}
        />
      ))}
    </div>
  );
}
