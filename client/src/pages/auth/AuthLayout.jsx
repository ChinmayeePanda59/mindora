import { Sparkles } from 'lucide-react';
import { BRAND_PILLARS } from '../../config/navigation.js';

export function AuthLayout({ heading, subheading, children }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden bg-white border border-lavender-100 shadow-soft">
        {/* Left brand panel */}
        <div className="lg:col-span-5 bg-gradient-to-br from-lavender-700 via-lavender-600 to-softblue-600 text-white p-8 sm:p-10 flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-xs border border-white/20 text-xs font-semibold tracking-wide">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>MINDORA CAMPUS WELLBEING</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold leading-snug tracking-tight">
              Your voice matters. Your support shouldn&apos;t stop at asking.
            </h1>

            <p className="text-sm text-lavender-100 leading-relaxed">
              Early wellbeing check-ins, transparent support routing, and coordinated campus care—built with strict student privacy.
            </p>
          </div>

          <div className="space-y-4">
            {BRAND_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-xs"
                >
                  <div className="flex items-center gap-2.5 text-sm font-semibold">
                    <Icon className="h-4.5 w-4.5 text-softblue-200 shrink-0" aria-hidden="true" />
                    <span>{pillar.title}</span>
                  </div>
                  <p className="text-xs text-lavender-100/90 mt-1.5 leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right form panel */}
        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center bg-white">
          <div className="max-w-md w-full mx-auto space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">{heading}</h2>
              {subheading && <p className="text-sm text-slate-500 mt-1">{subheading}</p>}
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
