import { Link, useLocation } from 'react-router-dom';
import { getAppPagePath, getRouteLabel } from '@/app/router/routeMeta';

export const Breadcrumbs = () => {
  const location = useLocation();
  const parts = location.pathname.split('/').filter(Boolean);

  return (
    <nav className="breadcrumbs" aria-label="Breadcrumbs">
      <Link to={getAppPagePath('dashboard')}>{getRouteLabel('/') ?? 'Home'}</Link>
      {parts.map((part, index) => {
        const path = `/${parts.slice(0, index + 1).join('/')}`;
        const label = getRouteLabel(path) ?? part.charAt(0).toUpperCase() + part.slice(1);

        return (
          <span key={path}>
            / <Link to={path}>{label}</Link>
          </span>
        );
      })}
    </nav>
  );
};
