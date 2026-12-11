import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth, getHomePathForRole } from './context/AuthContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { ProtectedRoute } from './components/layout/ProtectedRoute.jsx';
import { PageLoader } from './components/common/LoadingState.jsx';
import { LoginPage } from './pages/auth/LoginPage.jsx';
import { RegisterPage } from './pages/auth/RegisterPage.jsx';

const lazyNamed = (loader, name) =>
  lazy(() => loader().then((mod) => ({ default: mod[name] })));

const StudentShell = lazyNamed(() => import('./pages/shells/StudentShell.jsx'), 'StudentShell');
const MentorShell = lazyNamed(() => import('./pages/shells/MentorShell.jsx'), 'MentorShell');
const CounsellorShell = lazyNamed(
  () => import('./pages/shells/CounsellorShell.jsx'),
  'CounsellorShell'
);
const AdminShell = lazyNamed(() => import('./pages/shells/AdminShell.jsx'), 'AdminShell');

const StudentOverviewPage = lazyNamed(
  () => import('./pages/student/StudentOverviewPage.jsx'),
  'StudentOverviewPage'
);
const StudentCheckInPage = lazyNamed(
  () => import('./pages/student/StudentCheckInPage.jsx'),
  'StudentCheckInPage'
);
const StudentTrendsPage = lazyNamed(
  () => import('./pages/student/StudentTrendsPage.jsx'),
  'StudentTrendsPage'
);
const StudentActionPlansPage = lazyNamed(
  () => import('./pages/student/StudentActionPlansPage.jsx'),
  'StudentActionPlansPage'
);
const StudentSupportPage = lazyNamed(
  () => import('./pages/student/StudentSupportPage.jsx'),
  'StudentSupportPage'
);
const StudentAppointmentsPage = lazyNamed(
  () => import('./pages/student/StudentAppointmentsPage.jsx'),
  'StudentAppointmentsPage'
);

const MentorOverviewPage = lazyNamed(
  () => import('./pages/mentor/MentorOverviewPage.jsx'),
  'MentorOverviewPage'
);
const MentorCasesPage = lazyNamed(
  () => import('./pages/mentor/MentorCasesPage.jsx'),
  'MentorCasesPage'
);
const MentorAppointmentsPage = lazyNamed(
  () => import('./pages/mentor/MentorAppointmentsPage.jsx'),
  'MentorAppointmentsPage'
);

const CounsellorOverviewPage = lazyNamed(
  () => import('./pages/counsellor/CounsellorOverviewPage.jsx'),
  'CounsellorOverviewPage'
);
const CounsellorCasesPage = lazyNamed(
  () => import('./pages/counsellor/CounsellorCasesPage.jsx'),
  'CounsellorCasesPage'
);
const CounsellorAppointmentsPage = lazyNamed(
  () => import('./pages/counsellor/CounsellorAppointmentsPage.jsx'),
  'CounsellorAppointmentsPage'
);

const AdminOverviewPage = lazyNamed(
  () => import('./pages/admin/AdminOverviewPage.jsx'),
  'AdminOverviewPage'
);
const AdminAnalyticsPage = lazyNamed(
  () => import('./pages/admin/AdminAnalyticsPage.jsx'),
  'AdminAnalyticsPage'
);
const AdminPrivacyPage = lazyNamed(
  () => import('./pages/admin/AdminPrivacyPage.jsx'),
  'AdminPrivacyPage'
);

function RootRedirect() {
  const { isAuthenticated, isBootstrapping, user } = useAuth();
  if (isBootstrapping) return <PageLoader />;
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomePathForRole(user.role)} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <NotificationProvider>
        <AuthProvider>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Public routes */}
              <Route path="/" element={<RootRedirect />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Student protected dashboard */}
              <Route element={<ProtectedRoute allowedRoles={['student']} />}>
                <Route path="/student" element={<StudentShell />}>
                  <Route index element={<StudentOverviewPage />} />
                  <Route path="checkin" element={<StudentCheckInPage />} />
                  <Route path="trends" element={<StudentTrendsPage />} />
                  <Route path="action-plans" element={<StudentActionPlansPage />} />
                  <Route path="support" element={<StudentSupportPage />} />
                  <Route path="appointments" element={<StudentAppointmentsPage />} />
                </Route>
              </Route>

              {/* Faculty Mentor protected dashboard */}
              <Route element={<ProtectedRoute allowedRoles={['mentor']} />}>
                <Route path="/mentor" element={<MentorShell />}>
                  <Route index element={<MentorOverviewPage />} />
                  <Route path="cases" element={<MentorCasesPage />} />
                  <Route path="appointments" element={<MentorAppointmentsPage />} />
                </Route>
              </Route>

              {/* Counsellor protected dashboard */}
              <Route element={<ProtectedRoute allowedRoles={['counsellor']} />}>
                <Route path="/counsellor" element={<CounsellorShell />}>
                  <Route index element={<CounsellorOverviewPage />} />
                  <Route path="cases" element={<CounsellorCasesPage />} />
                  <Route path="appointments" element={<CounsellorAppointmentsPage />} />
                </Route>
              </Route>

              {/* College Admin protected dashboard */}
              <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                <Route path="/admin" element={<AdminShell />}>
                  <Route index element={<AdminOverviewPage />} />
                  <Route path="analytics" element={<AdminAnalyticsPage />} />
                  <Route path="privacy" element={<AdminPrivacyPage />} />
                </Route>
              </Route>

              {/* Catch-all */}
              <Route path="*" element={<RootRedirect />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </NotificationProvider>
    </BrowserRouter>
  );
}
