import { Suspense, lazy, type ReactNode } from 'react';
import { AuthGuard } from '@/features/auth/AuthGuard';
import { PlanGuard } from '@/features/auth/PlanGuard';
import { RoleGuard } from '@/features/auth/RoleGuard';
import { AppShell } from '@/app/layout/AppShell';
import { PlanAccessFallbackPage, RoleAccessFallbackPage } from '@/components/shared/FeatureAccess';
import { appPageRouteMeta, getPublicRoutePath, type AppPageId, type AppPageRouteMeta } from '@/app/router/routeMeta';
import { LoginPage } from '@/pages/login';
import { NotFoundPage, RouteErrorPage } from '@/app/router/RouteErrorPage';

const DashboardPage = lazy(() => import('@/pages/dashboard').then((module) => ({ default: module.DashboardPage })));
const FleetPage = lazy(() => import('@/pages/fleet').then((module) => ({ default: module.FleetPage })));
const DriversPage = lazy(() => import('@/pages/drivers').then((module) => ({ default: module.DriversPage })));
const DispatchPage = lazy(() => import('@/pages/dispatch').then((module) => ({ default: module.DispatchPage })));
const RidesPage = lazy(() => import('@/pages/rides').then((module) => ({ default: module.RidesPage })));
const OperationsPage = lazy(() => import('@/pages/operations').then((module) => ({ default: module.OperationsPage })));
const PaymentCompletePage = lazy(() =>
  import('@/pages/rides').then((module) => ({ default: module.PaymentCompletePage }))
);
const OrganizationSettingsPage = lazy(() =>
  import('@/pages/organization-settings').then((module) => ({ default: module.OrganizationSettingsPage }))
);
const ReportsPage = lazy(() => import('@/pages/reports').then((module) => ({ default: module.ReportsPage })));
const AnalyticsPage = lazy(() => import('@/pages/analytics').then((module) => ({ default: module.AnalyticsPage })));
const SaasOverviewPage = lazy(() => import('@/pages/super-admin').then((module) => ({ default: module.SaasOverviewPage })));
const TrackingPage = lazy(() => import('@/pages/tracking').then((module) => ({ default: module.TrackingPage })));

const withSuspense = (element: ReactNode) => (
  <Suspense fallback={<div className="empty-state">Se încarcă modulul...</div>}>{element}</Suspense>
);

type AppPageRouteConfig = AppPageRouteMeta & {
  element: ReactNode;
};

const buildAppPageElement = ({
  element,
  title,
  description,
  requiredRoles,
  requiredPlans,
  planFallbackCardTitle,
}: AppPageRouteConfig) => {
  if (!requiredRoles) {
    return withSuspense(element);
  }

  const roleGuardedElement = (
    <RoleGuard
      allowedRoles={requiredRoles}
      fallback={<RoleAccessFallbackPage title={title} description={description} />}
    >
      {requiredPlans ? (
        <PlanGuard
          allowedPlans={requiredPlans}
          fallback={
            <PlanAccessFallbackPage
              title={title}
              description={description}
              cardTitle={planFallbackCardTitle}
            />
          }
        >
          {element}
        </PlanGuard>
      ) : (
        element
      )}
    </RoleGuard>
  );

  return withSuspense(roleGuardedElement);
};

const appPageElements: Record<AppPageId, ReactNode> = {
  dashboard: <DashboardPage />,
  fleet: <FleetPage />,
  drivers: <DriversPage />,
  dispatch: <DispatchPage />,
  rides: <RidesPage />,
  operations: <OperationsPage />,
  organizationSettings: <OrganizationSettingsPage />,
  paymentComplete: <PaymentCompletePage />,
  reports: <ReportsPage />,
  analytics: <AnalyticsPage />,
  saasOverview: <SaasOverviewPage />,
};

const appPageRoutes: AppPageRouteConfig[] = appPageRouteMeta.map((route) => ({
  ...route,
  element: appPageElements[route.id],
}));

export const routes = [
  {
    // Catches errors outside the app shell (login, guards, the shell itself).
    errorElement: <RouteErrorPage />,
    children: [
      {
        path: getPublicRoutePath('login'),
        element: <LoginPage />,
      },
      {
        path: getPublicRoutePath('tracking'),
        element: withSuspense(<TrackingPage />),
      },
      {
        element: <AuthGuard />,
        children: [
          {
            element: <AppShell />,
            children: appPageRoutes.map((route) => ({
              path: route.path,
              element: buildAppPageElement(route),
              // Page-level errors render inside the shell, so navigation stays usable.
              errorElement: <RouteErrorPage />,
            })),
          },
        ],
      },
      {
        path: '*',
        element: <NotFoundPage />,
      },
    ],
  },
];
