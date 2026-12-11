import { Menu } from 'lucide-react';
import { NotificationMenu } from '../common/NotificationMenu.jsx';
import { ProfileMenu } from './ProfileMenu.jsx';

export function Topbar({ title, subtitle, onOpenMobileMenu, rightAction = null }) {
  return (
    <header className="sticky top-0 z-30 mindora-glass border-b border-lavender-100/80">
      <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden h-10 w-10 rounded-xl border border-lavender-100 bg-white hover:bg-lavender-50 text-slate-700 flex items-center justify-center"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs text-slate-500 truncate hidden sm:block">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {rightAction}
          <NotificationMenu />
          <ProfileMenu />
        </div>
      </div>
    </header>
  );
}
