import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth, getHomePathForRole } from '../../context/AuthContext.jsx';
import { PageLoader } from '../common/LoadingState.jsx';

export function ProtectedRoute({ allowedRoles = null, children = null }) {
  const { isAuthenticated, isBootstrapping, user } = useAuth();
  const location = useLocation();

  if (isBootstrapping) {
    return <PageLoader label="Verifying your MINDORA session..." />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (Array.isArray(allowedRoles) && !allowedRoles.includes(user.role)) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  return children || <Outlet />;
}
