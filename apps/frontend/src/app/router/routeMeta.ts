import type { PlanType } from '@taxi/shared';
import type { UserRole } from '@/types/auth.types';
import { PREMIUM_REPORT_PLANS } from '@/utils/planAccess';
import {
  DISPATCH_ROUTE_ROLES,
  DRIVERS_ROUTE_ROLES,
  FLEET_ROUTE_ROLES,
  OPERATIONS_ROUTE_ROLES,
  REPORTS_ROUTE_ROLES,
  RIDES_ROUTE_ROLES,
  SAAS_OVERVIEW_ROUTE_ROLES,
  TENANT_SETTINGS_ROUTE_ROLES,
} from '@/utils/roleAccess';

export type AppNavigationItem = {
  path: string;
  label: string;
  requiredPlans?: readonly PlanType[];
  requiredRoles?: readonly UserRole[];
};

export type AppPageSectionMeta = {
  title: string;
  description?: string;
};

export type AppPageRouteMeta = {
  id: string;
  path: string;
  title: string;
  description: string;
  stateCopy?: {
    loadingMessage: string;
    errorCardTitle: string;
    errorCardDescription: string;
    errorFallbackMessage: string;
  };
  sections?: Record<string, AppPageSectionMeta>;
  requiredRoles?: readonly UserRole[];
  requiredPlans?: readonly PlanType[];
  navigationLabel?: string;
  breadcrumbLabel?: string;
  planFallbackCardTitle?: string;
};

export type ProtectedPageRouteMeta = AppPageRouteMeta & {
  requiredRoles: readonly UserRole[];
};

export type PublicRouteMeta = {
  id: string;
  path: string;
  title: string;
};

export const APP_DOCUMENT_TITLE = 'Taxi Operations Platform';

type RoutePathParamValue = string | number | boolean;
type RouteSearchParamValue = string | number | boolean | null | undefined;

export type PaymentCompleteRouteParams = {
  rideId?: string | null;
  paymentIntentClientSecret?: string | null;
};

export const dashboardPageRouteMeta = {
  id: 'dashboard',
  path: '/',
  title: 'Dashboard principal',
  description: 'Punctul central pentru operațiuni live, alerte documente și indicatori financiari.',
  stateCopy: {
    loadingMessage: 'Se încarcă dashboard-ul operațional...',
    errorCardTitle: 'Dashboard indisponibil',
    errorCardDescription: 'Indicatorii live nu au putut fi încărcați din backend.',
    errorFallbackMessage: 'Nu am putut încărca dashboard-ul operațional.',
  },
  sections: {
    topDrivers: {
      title: 'Top șoferi',
      description: 'Performanță curentă și venit generat',
    },
    unavailableVehicles: {
      title: 'Vehicule indisponibile',
      description: 'Necesită acțiune administrativă',
    },
    documentAlerts: {
      title: 'Alerte documente',
      description: 'Documente care expiră în următoarele 30 de zile',
    },
  },
  requiredRoles: undefined,
  requiredPlans: undefined,
  navigationLabel: 'Dashboard',
  breadcrumbLabel: 'Dashboard',
} as const satisfies AppPageRouteMeta;

export const protectedPageRouteMeta: readonly ProtectedPageRouteMeta[] = [
  {
    id: 'fleet',
    path: '/fleet',
    title: 'Gestionare flotă auto',
    description: 'Administrare vehicule, documente, revizii și atașamente scanate.',
    stateCopy: {
      loadingMessage: 'Se încarcă flota din backend...',
      errorCardTitle: 'Flotă indisponibilă',
      errorCardDescription: 'Datele despre vehicule nu au putut fi încărcate.',
      errorFallbackMessage: 'Nu am putut încărca vehiculele.',
    },
    sections: {
      list: {
        title: 'Listă vehicule',
        description: 'Filtrare după status, categorie și șofer alocat',
      },
      form: {
        title: 'Formular vehicul',
        description: 'Adăugare sau editare metadate și documente',
      },
      documents: {
        title: 'Upload documente',
        description: 'Încarcă documente direct pentru vehiculul selectat din listă',
      },
    },
    requiredRoles: FLEET_ROUTE_ROLES,
    navigationLabel: 'Flotă',
    breadcrumbLabel: 'Flotă',
  },
  {
    id: 'drivers',
    path: '/drivers',
    title: 'Gestionare șoferi',
    description: 'Profil complet, documente, status operațional, onboarding și revizie administrativă.',
    stateCopy: {
      loadingMessage: 'Se încarcă șoferii din backend...',
      errorCardTitle: 'Șoferi indisponibili',
      errorCardDescription: 'Datele operaționale despre șoferi nu au putut fi încărcate.',
      errorFallbackMessage: 'Nu am putut încărca șoferii.',
    },
    sections: {
      list: {
        title: 'Listă șoferi',
        description: 'Filtrare după status, vehicul și disponibilitate',
      },
      formCreate: {
        title: 'Adaugă șofer nou',
        description: 'Completează datele pentru a crea un nou șofer',
      },
      formEdit: {
        title: 'Formular șofer',
        description: 'Actualizare date personale și profesionale pentru șoferul selectat',
      },
      documents: {
        title: 'Documente și avatar',
      },
      account: {
        title: 'Cont și onboarding',
      },
      reviewLocked: {
        title: 'Review restricționat',
        description: 'Dosarele trimise la review pot fi procesate doar de rolurile administrative.',
      },
      reviewUnavailable: {
        title: 'Revizie indisponibilă',
        description: 'Dosarele trimise la revizie nu au putut fi încărcate.',
      },
      reviewEmpty: {
        title: 'Nimic de revizuit',
        description: 'Toate dosarele noi au fost deja procesate sau încă nu au ajuns la etapa de review.',
      },
    },
    requiredRoles: DRIVERS_ROUTE_ROLES,
    navigationLabel: 'Șoferi',
    breadcrumbLabel: 'Șoferi',
  },
  {
    id: 'dispatch',
    path: '/dispatch',
    title: 'Dispecerat live',
    description: 'Date reale din API pentru curse și șoferi, cu actualizări live de status și locație prin WebSocket.',
    stateCopy: {
      loadingMessage: 'Se încarcă dispeceratul din backend...',
      errorCardTitle: 'Dispecerat indisponibil',
      errorCardDescription: 'Nu am putut încărca cursele sau șoferii pentru modulul live.',
      errorFallbackMessage: 'Nu am putut încărca dispeceratul live.',
    },
    sections: {
      activeRides: {
        title: 'Curse active și pending',
        description: 'Dispecerul poate selecta o cursă pentru chat, reasignare manuală sau anulare operațională.',
      },
      createRide: {
        title: 'Creare cursă',
        description: 'Trimite o cursă reală către backend și actualizează lista operativă.',
      },
      driverChat: {
        title: 'Chat dispecer ↔ șofer',
        description: 'Conversație live per cursă, persistată în backend.',
      },
    },
    requiredRoles: DISPATCH_ROUTE_ROLES,
    navigationLabel: 'Dispecerat',
    breadcrumbLabel: 'Dispecerat',
  },
  {
    id: 'rides',
    path: '/rides',
    title: 'Curse și comenzi',
    description: 'Tabel operațional cu filtre, detaliu cursă și pregătire pentru export server-side.',
    stateCopy: {
      loadingMessage: 'Se încarcă cursele din backend...',
      errorCardTitle: 'Curse indisponibile',
      errorCardDescription: 'Lista curselor nu a putut fi încărcată din backend.',
      errorFallbackMessage: 'Nu am putut încărca cursele.',
    },
    sections: {
      filters: {
        title: 'Filtre curse',
        description: 'Status, adresă sau șofer',
      },
      table: {
        title: 'Tabel curse',
        description: 'Paginare server-side și filtre avansate în etapa următoare',
      },
    },
    requiredRoles: RIDES_ROUTE_ROLES,
    navigationLabel: 'Curse',
    breadcrumbLabel: 'Curse',
  },
  {
    id: 'operations',
    path: '/operations',
    title: 'Operațiuni',
    description: 'Planificare ture și jurnal de audit peste evenimentele deja capturate de middleware.',
    sections: {
      shiftTemplate: {
        title: 'Template tură',
        description: 'Salvează intervale reutilizabile pentru planificare rapidă.',
      },
      shiftEditorCreate: {
        title: 'Planifică tură',
        description: 'Planificare manuală cu șofer, vehicul și interval exact.',
      },
      shiftEditorEdit: {
        title: 'Editează tură',
        description: 'Planificare manuală cu șofer, vehicul și interval exact.',
      },
      activeTemplates: {
        title: 'Template-uri active',
        description: 'Intervalele salvate la nivel de organizație.',
      },
      scheduledShifts: {
        title: 'Ture programate',
        description: 'Programul operațional filtrat pe interval.',
      },
      auditLog: {
        title: 'Jurnal de audit',
        description: 'Listă filtrabilă din evenimentele persistate de middleware-ul Prisma.',
      },
      auditLocked: {
        title: 'Audit indisponibil',
        description: 'Rolul curent nu are acces la jurnalul de audit.',
      },
    },
    requiredRoles: OPERATIONS_ROUTE_ROLES,
    navigationLabel: 'Operațiuni',
    breadcrumbLabel: 'Operațiuni',
  },
  {
    id: 'organizationSettings',
    path: '/organization/settings',
    title: 'Setări organizație',
    description: 'Branding per organizație, feature flags și sumarul abonamentului SaaS curent.',
    stateCopy: {
      loadingMessage: 'Se încarcă setările organizației...',
      errorCardTitle: 'Setări indisponibile',
      errorCardDescription: 'Configurația tenantului curent nu a putut fi încărcată.',
      errorFallbackMessage: 'Nu am putut încărca setările organizației.',
    },
    requiredRoles: TENANT_SETTINGS_ROUTE_ROLES,
    navigationLabel: 'Organizație',
    breadcrumbLabel: 'Organizație',
  },
  {
    id: 'paymentComplete',
    path: '/rides/payment-complete',
    title: 'Confirmare plată',
    description: 'Rezultatul final al plății pentru cursa selectată.',
    requiredRoles: RIDES_ROUTE_ROLES,
    breadcrumbLabel: 'Confirmare plată',
  },
  {
    id: 'reports',
    path: '/reports',
    title: 'Rapoarte și analize',
    description: 'KPI-uri operaționale, performanță flotă și export PDF asincron.',
    stateCopy: {
      loadingMessage: 'Se pregătesc rapoartele comparative...',
      errorCardTitle: 'Rapoarte indisponibile',
      errorCardDescription: 'Setul de rapoarte nu a putut fi încărcat din backend.',
      errorFallbackMessage: 'Nu am putut încărca rapoartele.',
    },
    requiredRoles: REPORTS_ROUTE_ROLES,
    requiredPlans: PREMIUM_REPORT_PLANS,
    navigationLabel: 'Rapoarte',
    breadcrumbLabel: 'Rapoarte',
    planFallbackCardTitle: 'Rapoarte premium',
  },
  {
    id: 'saasOverview',
    path: '/super-admin/saas',
    title: 'Dashboard comercial SaaS',
    description: 'MRR, distribuție pe planuri și vizibilitate comercială pe toate organizațiile din platformă.',
    stateCopy: {
      loadingMessage: 'Se încarcă overview-ul comercial SaaS...',
      errorCardTitle: 'Dashboard SaaS indisponibil',
      errorCardDescription: 'Datele comerciale cross-tenant nu au putut fi încărcate.',
      errorFallbackMessage: 'Nu am putut încărca dashboard-ul comercial.',
    },
    requiredRoles: SAAS_OVERVIEW_ROUTE_ROLES,
    navigationLabel: 'SaaS',
    breadcrumbLabel: 'SaaS',
  },
] as const;

export const appPageRouteMeta = [dashboardPageRouteMeta, ...protectedPageRouteMeta] as const satisfies readonly AppPageRouteMeta[];

export type AppPagePath = (typeof appPageRouteMeta)[number]['path'];
export type AppPageId = (typeof appPageRouteMeta)[number]['id'];
export type ProtectedPagePath = (typeof protectedPageRouteMeta)[number]['path'];

export const publicRouteMeta = [
  { id: 'login', path: '/login', title: 'Autentificare sistem taxi' },
  { id: 'tracking', path: '/track/:token', title: 'Tracking public cursă' },
] as const satisfies readonly PublicRouteMeta[];

export type PublicRouteId = (typeof publicRouteMeta)[number]['id'];

export const appNavigation: readonly AppNavigationItem[] = [
  ...appPageRouteMeta.flatMap((route) =>
    route.navigationLabel
      ? [
          {
            path: route.path,
            label: route.navigationLabel,
            requiredPlans: route.requiredPlans,
            requiredRoles: route.requiredRoles,
          },
        ]
      : []
  ),
];

const routeLabelEntries: ReadonlyArray<readonly [string, string]> = [
  ...appPageRouteMeta.map(
    (route): readonly [string, string] => [route.path, route.breadcrumbLabel ?? route.navigationLabel ?? route.title]
  ),
];

const routeLabelMap = new Map<string, string>(routeLabelEntries);
const appPageRouteMetaByIdMap = new Map<AppPageId, AppPageRouteMeta>(
  appPageRouteMeta.map((route): readonly [AppPageId, AppPageRouteMeta] => [route.id, route])
);
const publicRouteMetaByIdMap = new Map<PublicRouteId, PublicRouteMeta>(
  publicRouteMeta.map((route): readonly [PublicRouteId, PublicRouteMeta] => [route.id, route])
);
const appPageRouteMetaMap = new Map<AppPagePath, AppPageRouteMeta>(
  appPageRouteMeta.map((route): readonly [AppPagePath, AppPageRouteMeta] => [route.path, route])
);
const protectedPageRouteMetaMap = new Map<ProtectedPagePath, ProtectedPageRouteMeta>(
  protectedPageRouteMeta.map((route) => [route.path, route])
);

export const getRouteLabel = (path: string) => routeLabelMap.get(path);

export const findAppPageRouteMeta = (path: string) => appPageRouteMetaMap.get(path as AppPagePath);

export const getAppPageRouteMetaById = (id: AppPageId) => {
  const route = appPageRouteMetaByIdMap.get(id);

  if (!route) {
    throw new Error(`App route metadata missing for id: ${id}`);
  }

  return route;
};

export const getAppPagePath = (id: AppPageId) => getAppPageRouteMetaById(id).path;

export const getAppPageSections = (id: AppPageId) => {
  const sections = getAppPageRouteMetaById(id).sections;

  if (!sections) {
    throw new Error(`App page section metadata missing for id: ${id}`);
  }

  return sections;
};

export const getPublicRouteMeta = (id: PublicRouteId) => {
  const route = publicRouteMetaByIdMap.get(id);

  if (!route) {
    throw new Error(`Public route metadata missing for id: ${id}`);
  }

  return route;
};

export const getPublicRoutePath = (id: PublicRouteId) => getPublicRouteMeta(id).path;

const replaceRoutePathParams = (path: string, pathParams?: Record<string, RoutePathParamValue>) =>
  path.replace(/:([A-Za-z0-9_]+)/g, (_match, key: string) => {
    const value = pathParams?.[key];

    if (value === undefined || value === '') {
      throw new Error(`Route path parameter "${key}" is required for path "${path}"`);
    }

    return encodeURIComponent(String(value));
  });

export const buildPublicRoutePath = (id: PublicRouteId, pathParams?: Record<string, RoutePathParamValue>) =>
  replaceRoutePathParams(getPublicRoutePath(id), pathParams);

export const buildAbsolutePublicRouteUrl = (
  origin: string,
  id: PublicRouteId,
  pathParams?: Record<string, RoutePathParamValue>
) => `${origin}${buildPublicRoutePath(id, pathParams)}`;

export const buildTrackingRoutePath = (token: string) => buildPublicRoutePath('tracking', { token });

export const buildAbsoluteTrackingUrl = (origin: string, token: string) =>
  buildAbsolutePublicRouteUrl(origin, 'tracking', { token });

export const buildDocumentTitle = (pageTitle?: string) =>
  pageTitle ? `${pageTitle} | ${APP_DOCUMENT_TITLE}` : APP_DOCUMENT_TITLE;

const buildSearchParams = (params?: Record<string, RouteSearchParamValue>) => {
  const searchParams = new URLSearchParams();

  if (!params) {
    return searchParams;
  }

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') {
      return;
    }

    searchParams.set(key, String(value));
  });

  return searchParams;
};

export const buildAppPagePathWithSearch = (id: AppPageId, params?: Record<string, RouteSearchParamValue>) => {
  const path = getAppPagePath(id);
  const search = buildSearchParams(params).toString();

  return search ? `${path}?${search}` : path;
};

export const buildAbsoluteAppPageUrl = (
  origin: string,
  id: AppPageId,
  params?: Record<string, RouteSearchParamValue>
) => `${origin}${buildAppPagePathWithSearch(id, params)}`;

export const buildPaymentCompleteRoutePath = ({ rideId, paymentIntentClientSecret }: PaymentCompleteRouteParams) =>
  buildAppPagePathWithSearch('paymentComplete', {
    rideId,
    payment_intent_client_secret: paymentIntentClientSecret,
  });

export const buildAbsolutePaymentCompleteUrl = (origin: string, params: PaymentCompleteRouteParams) =>
  buildAbsoluteAppPageUrl(origin, 'paymentComplete', {
    rideId: params.rideId,
    payment_intent_client_secret: params.paymentIntentClientSecret,
  });

export const readPaymentCompleteRouteParams = (searchParams: URLSearchParams): Required<PaymentCompleteRouteParams> => ({
  rideId: searchParams.get('rideId'),
  paymentIntentClientSecret: searchParams.get('payment_intent_client_secret'),
});

export const getAppPageRouteMeta = (path: AppPagePath) => {
  const route = findAppPageRouteMeta(path);

  if (!route) {
    throw new Error(`App route metadata missing for path: ${path}`);
  }

  return route;
};

export const getProtectedPageRouteMeta = (path: ProtectedPagePath) => {
  const route = protectedPageRouteMetaMap.get(path);

  if (!route) {
    throw new Error(`Protected route metadata missing for path: ${path}`);
  }

  return route;
};
