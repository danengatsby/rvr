import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import {
  APP_DOCUMENT_TITLE,
  appNavigation,
  appPageRouteMeta,
  buildAbsoluteAppPageUrl,
  buildAbsolutePaymentCompleteUrl,
  buildAbsolutePublicRouteUrl,
  buildAbsoluteTrackingUrl,
  buildDocumentTitle,
  buildAppPagePathWithSearch,
  buildPaymentCompleteRoutePath,
  buildPublicRoutePath,
  buildTrackingRoutePath,
  dashboardPageRouteMeta,
  findAppPageRouteMeta,
  getAppPageSections,
  getAppPagePath,
  getAppPageRouteMeta,
  getAppPageRouteMetaById,
  getPublicRouteMeta,
  getPublicRoutePath,
  getProtectedPageRouteMeta,
  getRouteLabel,
  protectedPageRouteMeta,
  publicRouteMeta,
  readPaymentCompleteRouteParams,
} from '@/app/router/routeMeta';

const collectMountedPaths = (routeDefinitions: readonly RouteObject[]): string[] =>
  routeDefinitions.flatMap((route) => [
    ...(typeof route.path === 'string' ? [route.path] : []),
    ...(route.children ? collectMountedPaths(route.children) : []),
  ]);

const loadMountedPaths = async () => {
  const localStorageMock = {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
    key: vi.fn(),
    length: 0,
  };

  vi.stubGlobal('localStorage', localStorageMock);
  vi.stubGlobal('window', {
    localStorage: localStorageMock,
    location: {
      href: 'http://localhost/',
    },
    matchMedia: vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
  vi.stubGlobal('document', {
    documentElement: {
      classList: {
        toggle: vi.fn(),
      },
    },
  });

  const { routes } = await import('@/app/router/routes');

  return collectMountedPaths(routes);
};

describe('route metadata', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('derives navigation entries from the mounted routes that expose navigation metadata', async () => {
    const mountedPaths = new Set(await loadMountedPaths());

    expect(appNavigation.map((item) => item.path)).toEqual(
      appPageRouteMeta.filter((route) => route.navigationLabel && mountedPaths.has(route.path)).map((route) => route.path)
    );
  });

  it('keeps route metadata aligned with the mounted routes, including new pages', async () => {
    expect(await loadMountedPaths()).toEqual([
      ...publicRouteMeta.map((route) => route.path),
      ...appPageRouteMeta.map((route) => route.path),
      // Catch-all "page not found" route; intentionally has no page metadata.
      '*',
    ]);
  });

  it('resolves shared labels for breadcrumbs and navigation', () => {
    expect(getRouteLabel('/')).toBe('Dashboard');
    expect(getRouteLabel('/reports')).toBe('Rapoarte');
    expect(getRouteLabel('/rides/payment-complete')).toBe('Confirmare plată');
  });

  it('keeps reports metadata aligned with role and plan access', () => {
    const reportsRoute = protectedPageRouteMeta.find((route) => route.path === '/reports');

    expect(reportsRoute).toMatchObject({
      navigationLabel: 'Rapoarte',
      breadcrumbLabel: 'Rapoarte',
      planFallbackCardTitle: 'Rapoarte premium',
    });
    expect(reportsRoute?.requiredRoles.length).toBeGreaterThan(0);
    expect(reportsRoute?.requiredPlans?.length).toBeGreaterThan(0);
  });

  it('resolves protected page metadata from the shared route map', () => {
    expect(getProtectedPageRouteMeta('/drivers')).toMatchObject({
      title: 'Gestionare șoferi',
      description: 'Profil complet, documente, status operațional, onboarding și revizie administrativă.',
      stateCopy: {
        loadingMessage: 'Se încarcă șoferii din backend...',
        errorCardTitle: 'Șoferi indisponibili',
        errorCardDescription: 'Datele operaționale despre șoferi nu au putut fi încărcate.',
        errorFallbackMessage: 'Nu am putut încărca șoferii.',
      },
    });
  });

  it('keeps dashboard metadata in the same route source of truth', () => {
    expect(getAppPageRouteMeta('/')).toMatchObject({
      title: 'Dashboard principal',
      description: 'Punctul central pentru operațiuni live, alerte documente și indicatori financiari.',
      navigationLabel: 'Dashboard',
    });
    expect(getAppPageRouteMetaById('dashboard')).toMatchObject({
      path: '/',
    });
    expect(getAppPageSections('dispatch').activeRides).toMatchObject({
      title: 'Curse active și pending',
      description: 'Dispecerul poate selecta o cursă pentru chat, reasignare manuală sau anulare operațională.',
    });
    expect(getAppPageSections('drivers').reviewUnavailable).toMatchObject({
      title: 'Revizie indisponibilă',
      description: 'Dosarele trimise la revizie nu au putut fi încărcate.',
    });
    expect(getAppPageSections('operations').auditLog).toMatchObject({
      title: 'Jurnal de audit',
      description: 'Listă filtrabilă din evenimentele persistate de middleware-ul Prisma.',
    });
    expect(getAppPagePath('paymentComplete')).toBe('/rides/payment-complete');
    expect(buildAppPagePathWithSearch('rides', { rideId: 'ride_1', empty: '', missing: undefined })).toBe(
      '/rides?rideId=ride_1'
    );
    expect(buildAbsoluteAppPageUrl('https://dispatch.taxi.ro', 'rides', { rideId: 'ride_1' })).toBe(
      'https://dispatch.taxi.ro/rides?rideId=ride_1'
    );
    expect(
      buildPaymentCompleteRoutePath({
        rideId: 'ride_1',
        paymentIntentClientSecret: 'pi_secret',
      })
    ).toBe('/rides/payment-complete?rideId=ride_1&payment_intent_client_secret=pi_secret');
    expect(buildAbsolutePaymentCompleteUrl('https://dispatch.taxi.ro', { rideId: 'ride_1' })).toBe(
      'https://dispatch.taxi.ro/rides/payment-complete?rideId=ride_1'
    );
    expect(
      readPaymentCompleteRouteParams(
        new URLSearchParams('rideId=ride_1&payment_intent_client_secret=pi_secret')
      )
    ).toEqual({
      rideId: 'ride_1',
      paymentIntentClientSecret: 'pi_secret',
    });
    expect(buildDocumentTitle('Dispecerat live')).toBe(`Dispecerat live | ${APP_DOCUMENT_TITLE}`);
    expect(getPublicRouteMeta('login')).toMatchObject({
      title: 'Autentificare sistem taxi',
    });
    expect(getPublicRoutePath('login')).toBe('/login');
    expect(getPublicRoutePath('tracking')).toBe('/track/:token');
    expect(buildPublicRoutePath('login')).toBe('/login');
    expect(buildAbsolutePublicRouteUrl('https://app.taxi.ro', 'login')).toBe('https://app.taxi.ro/login');
    expect(buildTrackingRoutePath('tok-123')).toBe('/track/tok-123');
    expect(buildAbsoluteTrackingUrl('https://app.taxi.ro', 'tok-123')).toBe('https://app.taxi.ro/track/tok-123');
  });

  it('can resolve app page metadata from the current pathname', () => {
    expect(findAppPageRouteMeta('/dispatch')).toMatchObject({
      title: 'Dispecerat live',
    });
    expect(findAppPageRouteMeta('/rides/payment-complete')).toMatchObject({
      title: 'Confirmare plată',
    });
    expect(findAppPageRouteMeta('/missing-route')).toBeUndefined();
  });
});
