import { NavLink, Outlet } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/hooks/useAuth';

const navigation = [
  { path: '/organizations', label: 'Organizații' },
  { path: '/billing', label: 'Billing' },
  { path: '/system-health', label: 'System Health' },
];

export const AppShell = () => {
  const { logout, user, isLoggingOut } = useAuth();

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div>
          <div className="sidebar-mark">SA</div>
          <h1>Super Admin</h1>
          <p className="muted">Administrare cross-tenant</p>
        </div>

        <nav className="sidebar-nav">
          {navigation.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`.trim()}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="muted">{user?.email}</div>
          <Button variant="secondary" disabled={isLoggingOut} onClick={() => void logout()}>
            {isLoggingOut ? 'Se închide...' : 'Logout'}
          </Button>
        </div>
      </aside>

      <main className="layout-main">
        <Outlet />
      </main>
    </div>
  );
};
