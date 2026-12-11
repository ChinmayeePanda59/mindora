import { NavLink } from 'react-router-dom';
import { Sparkles, X, ShieldAlert } from 'lucide-react';
import { ROLE_META, ROLE_NAV_ITEMS } from '../../config/navigation.js';
import { Badge } from '../common/Badge.jsx';

export function Sidebar({ role, mobileOpen, onCloseMobile }) {
  const navItems = ROLE_NAV_ITEMS[role] || [];
  const roleMeta = ROLE_META[role] || ROLE_META.student;

  const navContent = (
    <div className="flex flex-col h-full bg-white/95 border-r border-lavender-100">
      {/* Brand header */}
      <div className="px-5 py-5 border-b border-lavender-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-lavender-600 via-lavender-500 to-softblue-500 text-white flex items-center justify-center shadow-sm">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-slate-900 block">
              MINDORA
            </span>
            <span className="text-[11px] font-medium text-lavender-700 block">
              Campus Wellbeing
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-xl text-slate-500 hover:bg-lavender-50"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Role Pill */}
      <div className="px-5 pt-4 pb-2">
        <Badge tone={roleMeta.badgeTone} dot className="w-full justify-center py-1">
          {roleMeta.workspaceTitle}
        </Badge>
      </div>

      {/* Navigation links */}
      <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto" aria-label="Workspace navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={Boolean(item.end)}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-gradient-to-r from-lavender-100 to-softblue-100/80 text-lavender-800 shadow-xs border border-lavender-200/70'
                    : 'text-slate-600 hover:bg-lavender-50/70 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Footer note */}
      <div className="p-4 border-t border-lavender-100">
        {role === 'student' ? (
          <NavLink
            to="/student/support"
            onClick={onCloseMobile}
            className="block rounded-2xl p-3.5 bg-gradient-to-br from-rose-50 to-lavender-50 border border-rose-200/80 hover:border-rose-300 transition-colors"
          >
            <div className="flex items-center gap-2 text-rose-700 font-semibold text-xs">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>I Need Help Now</span>
            </div>
            <p className="text-[11px] text-slate-600 mt-1">
              Immediate support escalation &amp; 24/7 campus helplines.
            </p>
          </NavLink>
        ) : (
          <div className="rounded-2xl p-3.5 bg-softblue-50/70 border border-softblue-100">
            <p className="text-xs font-semibold text-slate-800">Human-Centered Care</p>
            <p className="text-[11px] text-slate-600 mt-1">
              AI tools support clarity only—clinical and support decisions belong to people.
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{navContent}</aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-soft">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
