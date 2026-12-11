export function Card({
  children,
  className = '',
  hoverable = false,
  padding = 'p-6',
  ...props
}) {
  return (
    <section
      className={`rounded-2xl bg-white/95 border border-lavender-100/90 shadow-card ${
        hoverable ? 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-soft hover:border-lavender-200' : ''
      } ${padding} ${className}`}
      {...props}
    >
      {children}
    </section>
  );
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 mb-4 ${className}`}>
      <div>
        <h3 className="text-base font-semibold text-slate-900 tracking-tight">{title}</h3>
        {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
