import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router-dom';
import { appNavigation } from '@/app/router/routeMeta';
import { useSessionAccess } from '@/hooks/useSessionAccess';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';

export const Sidebar = () => {
  const { hasAccess, user } = useSessionAccess();
  const visibleNavigation = appNavigation.filter((item) => hasAccess(item));
  const tenantSettingsQuery = useQuery({
    queryKey: queryKeys.tenant.settings(),
    queryFn: () => apiService.getCurrentTenantSettings(),
    enabled: Boolean(user?.organizationId),
    staleTime: 60_000,
  });
  const branding = tenantSettingsQuery.data?.branding;
  const brandMark = branding?.mark || branding?.displayName?.slice(0, 2).toUpperCase();
  const brandName = branding?.displayName || user?.organizationName || 'RVR Taxi';
  // A firm's own mark and colors win; without them the platform logo is shown.
  const hasTenantMark = Boolean(brandMark || branding?.primaryColor);

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        {hasTenantMark ? (
          <div
            className="sidebar-brand-mark"
            style={
              branding?.primaryColor
                ? {
                    background: `linear-gradient(135deg, ${branding.primaryColor} 0%, ${branding.accentColor ?? branding.primaryColor} 100%)`,
                    color: '#ffffff',
                  }
                : undefined
            }
          >
            {brandMark ?? 'RVR'}
          </div>
        ) : (
          <img className="sidebar-brand-logo" src="/favicon.svg" alt="" />
        )}
        <div>
          <h1 className="sidebar-title">{brandName}</h1>
          <p className="sidebar-subtitle">Dispecerat</p>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Navigație principală">
        {visibleNavigation.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`.trim()
            }
            end={item.path === '/'}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
};
