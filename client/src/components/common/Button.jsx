import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-gradient-to-r from-lavender-600 to-lavender-500 text-white shadow-sm hover:from-lavender-700 hover:to-lavender-600 focus-visible:ring-lavender-400',
  secondary:
    'bg-softblue-50 text-softblue-700 border border-softblue-200 hover:bg-softblue-100 focus-visible:ring-softblue-300',
  outline:
    'bg-white text-slate-700 border border-lavender-200 hover:bg-lavender-50 hover:border-lavender-300 focus-visible:ring-lavender-300',
  ghost:
    'bg-transparent text-slate-600 hover:bg-lavender-50 hover:text-lavender-800 focus-visible:ring-lavender-300',
  danger:
    'bg-rose-600 text-white shadow-sm hover:bg-rose-700 focus-visible:ring-rose-400',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs rounded-xl gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-11 px-5 text-sm rounded-2xl gap-2',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  leftIcon: LeftIcon = null,
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-55 disabled:cursor-not-allowed ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
      ) : LeftIcon ? (
        <LeftIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : null}
      <span>{children}</span>
    </button>
  );
}
