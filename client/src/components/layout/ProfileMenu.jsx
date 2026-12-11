import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { ROLE_META } from '../../config/navigation.js';
import { Badge } from '../common/Badge.jsx';

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'M';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProfileMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  if (!user) return null;

  const roleMeta = ROLE_META[user.role] || ROLE_META.student;

  const handleLogout = () => {
    setOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Open profile menu"
        className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl border border-lavender-100 bg-white hover:bg-lavender-50/70 transition-colors"
      >
        <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-lavender-600 to-softblue-500 text-white text-xs font-semibold flex items-center justify-center shadow-xs">
          {getInitials(user.name)}
        </span>
        <div className="hidden sm:block text-left">
          <p className="text-xs font-semibold text-slate-900 leading-tight max-w-[140px] truncate">
            {user.name}
          </p>
          <p className="text-[11px] text-slate-500 leading-tight">{roleMeta.label}</p>
        </div>
        <ChevronDown className="h-4 w-4 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white border border-lavender-100 shadow-soft z-40 overflow-hidden">
          <div className="p-4 border-b border-lavender-100 bg-gradient-to-br from-lavender-50/80 to-softblue-50/60 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 truncate">{user.name}</span>
              <Badge tone={roleMeta.badgeTone}>{roleMeta.label}</Badge>
            </div>
            <p className="text-xs text-slate-600 truncate">{user.email}</p>
            {(user.department || user.specialization) && (
              <p className="text-[11px] text-slate-500 truncate">
                {user.department || user.specialization}
              </p>
            )}
          </div>

          <div className="p-1.5">
            <div className="px-3 py-2 text-xs text-slate-500 flex items-center gap-2">
              <UserIcon className="h-3.5 w-3.5 text-lavender-500" />
              <span>Signed in via JWT session</span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
