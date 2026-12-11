import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext.jsx';

export function NotificationMenu() {
  const [open, setOpen] = useState(false);
  const { alerts, unreadCount, markAlertRead, clearAlerts } = useNotifications();
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Notifications"
        aria-expanded={open}
        className="relative h-10 w-10 rounded-xl border border-lavender-100 bg-white hover:bg-lavender-50 text-slate-600 hover:text-lavender-700 flex items-center justify-center transition-colors"
      >
        <Bell className="h-4.5 w-4.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 h-4.5 min-w-[1.125rem] px-1 rounded-full bg-lavender-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-lavender-100 shadow-soft z-40 overflow-hidden">
          <div className="px-4 py-3 border-b border-lavender-100 bg-lavender-50/60 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Notifications</span>
            {alerts.length > 0 && (
              <button
                type="button"
                onClick={clearAlerts}
                className="text-xs font-medium text-lavender-700 hover:text-lavender-800 inline-flex items-center gap-1"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Clear all
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-lavender-50">
            {alerts.length === 0 ? (
              <div className="px-4 py-7 text-center">
                <p className="text-sm font-medium text-slate-700">No new notifications</p>
                <p className="text-xs text-slate-500 mt-1">
                  Updates from check-ins, support cases, and appointments appear here.
                </p>
              </div>
            ) : (
              alerts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => markAlertRead(item.id)}
                  className={`w-full text-left px-4 py-3 hover:bg-lavender-50/50 transition-colors ${
                    item.read ? 'opacity-70' : 'bg-softblue-50/35'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                  {item.message && (
                    <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{item.message}</p>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
