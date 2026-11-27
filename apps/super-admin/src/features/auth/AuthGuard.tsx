import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

export const AuthGuard = () => {
  const { isAuthenticated, isBootstrapping, user } = useAuth();
  const location = useLocation();

  if (isBootstrapping) {
    return <div className="empty-state">Se verifică sesiunea...</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (user?.role !== 'SUPER_ADMIN') {
    return <div className="empty-state">Accesul este permis doar utilizatorilor SUPER_ADMIN.</div>;
  }

  return <Outlet />;
};
