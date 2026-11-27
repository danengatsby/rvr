import { env } from '@/config/env';
import { IASI_CENTER, IASI_MAP_BOUNDS } from '@/config/map.constants';
import { prismaBaseClient } from '@/prisma/client';
import { getRequestContext } from '@/shared/request-context';
import { logger } from '@/utils/logger';

export type MapBoundsConfig = {
  latMin: number;
  latMax: number;
  lngMin: number;
  lngMax: number;
};

export type PublicMapConfig = {
  center: {
    lat: number;
    lng: number;
  };
  zoom: number;
  bounds: MapBoundsConfig;
  label: string;
};

const MAP_CONFIG_KEYS = ['MAP_CENTER', 'MAP_DEFAULT_ZOOM', 'MAP_BOUNDS', 'MAP_LABEL'] as const;
const DEFAULT_MAP_CONFIG: PublicMapConfig = {
  center: IASI_CENTER,
  zoom: 13,
  bounds: IASI_MAP_BOUNDS,
  label: 'Zona operațională',
};
const mapConfigCache = new Map<string, PublicMapConfig>();

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const toRecord = (value: unknown) => (value && typeof value === 'object' ? (value as Record<string, unknown>) : null);

const parseCenter = (value: unknown) => {
  const record = toRecord(value);
  const lat = record?.lat;
  const lng = record?.lng;

  if (isFiniteNumber(lat) && isFiniteNumber(lng)) {
    return { lat, lng };
  }

  return DEFAULT_MAP_CONFIG.center;
};

const parseBounds = (value: unknown) => {
  const record = toRecord(value);
  const latMin = record?.latMin;
  const latMax = record?.latMax;
  const lngMin = record?.lngMin;
  const lngMax = record?.lngMax;

  if ([latMin, latMax, lngMin, lngMax].every(isFiniteNumber)) {
    return {
      latMin: latMin as number,
      latMax: latMax as number,
      lngMin: lngMin as number,
      lngMax: lngMax as number,
    };
  }

  return DEFAULT_MAP_CONFIG.bounds;
};

const resolveZoom = (value: unknown) => (isFiniteNumber(value) ? Math.max(1, Math.round(value)) : DEFAULT_MAP_CONFIG.zoom);

const resolveLabel = (value: unknown) =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : DEFAULT_MAP_CONFIG.label;

const getCacheKey = (organizationId?: string) => organizationId ?? getRequestContext()?.organizationId ?? env.DEFAULT_TENANT_SLUG;

const resolveOrganizationId = async (organizationId?: string) => {
  if (organizationId) {
    return organizationId;
  }

  const requestOrganizationId = getRequestContext()?.organizationId;

  if (requestOrganizationId) {
    return requestOrganizationId;
  }

  const defaultOrganization = await prismaBaseClient.organization.findUnique({
    where: { slug: env.DEFAULT_TENANT_SLUG },
    select: { id: true },
  });

  return defaultOrganization?.id;
};

export const geoConfigService = {
  getDefaultMapConfig() {
    return DEFAULT_MAP_CONFIG;
  },

  getCachedMapConfig(organizationId?: string) {
    return mapConfigCache.get(getCacheKey(organizationId)) ?? DEFAULT_MAP_CONFIG;
  },

  getCachedMapCenter(organizationId?: string) {
    return this.getCachedMapConfig(organizationId).center;
  },

  async resolveMapConfig(organizationId?: string): Promise<PublicMapConfig> {
    const resolvedOrganizationId = await resolveOrganizationId(organizationId);
    const cacheKey = getCacheKey(resolvedOrganizationId);

    if (!resolvedOrganizationId) {
      return mapConfigCache.get(cacheKey) ?? DEFAULT_MAP_CONFIG;
    }

    try {
      const entries = await prismaBaseClient.appConfig.findMany({
        where: {
          organizationId: resolvedOrganizationId,
          key: {
            in: [...MAP_CONFIG_KEYS],
          },
        },
        select: {
          key: true,
          value: true,
        },
      });

      const configByKey = new Map(entries.map((entry) => [entry.key, entry.value]));
      const mapConfig: PublicMapConfig = {
        center: parseCenter(configByKey.get('MAP_CENTER')),
        zoom: resolveZoom(configByKey.get('MAP_DEFAULT_ZOOM')),
        bounds: parseBounds(configByKey.get('MAP_BOUNDS')),
        label: resolveLabel(configByKey.get('MAP_LABEL')),
      };

      mapConfigCache.set(cacheKey, mapConfig);
      return mapConfig;
    } catch (error) {
      logger.warn('Falling back to cached/default map config because AppConfig lookup failed', {
        organizationId: resolvedOrganizationId,
        error,
      });
      return mapConfigCache.get(cacheKey) ?? DEFAULT_MAP_CONFIG;
    }
  },

  async warmDefaultMapConfig() {
    const config = await this.resolveMapConfig();
    mapConfigCache.set(env.DEFAULT_TENANT_SLUG, config);
  },
};
