import { Navigate } from 'react-router-dom';
import { AuthGuard } from '@/features/auth/AuthGuard';
import { AppShell } from '@/app/layout/AppShell';
import { LoginPage } from '@/pages/login/LoginPage';
import { OrganizationsPage } from '@/pages/organizations/OrganizationsPage';
import { OrganizationDetailPage } from '@/pages/organizations/OrganizationDetailPage';
import { BillingPage } from '@/pages/billing/BillingPage';
import { SystemHealthPage } from '@/pages/system-health/SystemHealthPage';

export const routes = [
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    element: <AuthGuard />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: '/', element: <Navigate to="/organizations" replace /> },
          { path: '/organizations', element: <OrganizationsPage /> },
          { path: '/organizations/:id', element: <OrganizationDetailPage /> },
          { path: '/billing', element: <BillingPage /> },
          { path: '/system-health', element: <SystemHealthPage /> },
        ],
      },
    ],
  },
];
