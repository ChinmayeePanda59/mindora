import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar.jsx';
import { Topbar } from './Topbar.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { ROLE_META } from '../../config/navigation.js';

export function DashboardLayout({ title, subtitle, rightAction = null }) {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const role = user?.role || 'student';
  const roleMeta = ROLE_META[role] || ROLE_META.student;

  return (
    <div className="min-h-screen flex">
      <Sidebar
        role={role}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar
          title={title || roleMeta.workspaceTitle}
          subtitle={subtitle || "Your voice matters. Your support shouldn't stop at asking."}
          onOpenMobileMenu={() => setMobileOpen(true)}
          rightAction={rightAction}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
