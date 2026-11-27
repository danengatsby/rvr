import { Outlet } from 'react-router-dom';
import { Navbar } from '@/app/layout/Navbar';
import { Sidebar } from '@/app/layout/Sidebar';
import { useTenantBranding } from '@/hooks/useTenantBranding';

export const AppShell = () => {
  useTenantBranding();

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="app-content">
        <Navbar />
        <main className="layout-main">
          <div className="page-shell">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
