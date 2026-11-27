import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getPublicRoutePath } from '@/app/router/routeMeta';
import { useAuth } from '@/hooks/useAuth';

export const AuthGuard = () => {
  const { isAuthenticated, isBootstrapping } = useAuth();
  const location = useLocation();

  if (isBootstrapping) {
    return <div className="empty-state">Se verifică sesiunea...</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to={getPublicRoutePath('login')} replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
};
