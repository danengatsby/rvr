import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthSession } from '@taxi/shared';
import { useAuthStore } from '@/store/authStore';

describe('super-admin auth store', () => {
  const session: AuthSession = {
    accessToken: 'super-admin-token',
    user: {
      id: 'user-1',
      email: 'super-admin@taxi.test',
      fullName: 'Super Admin',
      role: 'SUPER_ADMIN',
      organizationId: 'platform',
      organizationName: 'Taxi Platform',
      organizationSlug: 'platform',
      organizationPlan: 'ENTERPRISE',
    },
  };

  beforeEach(() => {
    useAuthStore.setState({
      status: 'bootstrapping',
      user: null,
      accessToken: null,
    });
  });

  it('marks the session as authenticated when a super-admin login succeeds', () => {
    useAuthStore.getState().setSession(session);

    expect(useAuthStore.getState()).toMatchObject({
      status: 'authenticated',
      user: session.user,
      accessToken: session.accessToken,
    });
  });

  it('completes bootstrap and returns to anonymous after logout', () => {
    useAuthStore.getState().completeBootstrap();
    expect(useAuthStore.getState().status).toBe('anonymous');

    useAuthStore.getState().setSession(session);
    useAuthStore.getState().completeBootstrap();
    expect(useAuthStore.getState().status).toBe('authenticated');

    useAuthStore.getState().clearSession();
    expect(useAuthStore.getState()).toMatchObject({
      status: 'anonymous',
      user: null,
      accessToken: null,
    });
  });
});
