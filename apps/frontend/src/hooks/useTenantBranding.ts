import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import { useAuthStore } from '@/store/authStore';

const normalizeHex = (value?: string) => {
  const trimmed = value?.trim();
  return trimmed && /^#[0-9A-Fa-f]{6}$/.test(trimmed) ? trimmed : undefined;
};

const darkenHex = (value: string, factor: number) => {
  const normalized = normalizeHex(value) ?? '#0f766e';
  const nextChannel = (channel: string) => Math.max(0, Math.round(parseInt(channel, 16) * factor));
  const red = nextChannel(normalized.slice(1, 3)).toString(16).padStart(2, '0');
  const green = nextChannel(normalized.slice(3, 5)).toString(16).padStart(2, '0');
  const blue = nextChannel(normalized.slice(5, 7)).toString(16).padStart(2, '0');
  return `#${red}${green}${blue}`;
};

const resetBrandingVariables = (root: HTMLElement) => {
  ['--btn-primary', '--btn-primary-hover'].forEach((token) => {
    root.style.removeProperty(token);
  });
};

export const useTenantBranding = () => {
  const user = useAuthStore((state) => state.user);
  const tenantSettingsQuery = useQuery({
    queryKey: queryKeys.tenant.settings(),
    queryFn: () => apiService.getCurrentTenantSettings(),
    enabled: Boolean(user?.organizationId),
    staleTime: 60_000,
  });

  useEffect(() => {
    const root = document.documentElement;
    const primaryColor = normalizeHex(tenantSettingsQuery.data?.branding.primaryColor);

    if (!primaryColor) {
      resetBrandingVariables(root);
      return;
    }

    root.style.setProperty('--btn-primary', primaryColor);
    root.style.setProperty('--btn-primary-hover', darkenHex(primaryColor, 0.84));

    return () => {
      resetBrandingVariables(root);
    };
  }, [tenantSettingsQuery.data?.branding.primaryColor]);

  return tenantSettingsQuery;
};
