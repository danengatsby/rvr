import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientAuthSession } from '@taxi/shared';
import { useAuthStore } from '@/store/authStore';

describe('client auth store', () => {
  const session: ClientAuthSession = {
    accessToken: 'client-access-token',
    client: {
      id: 'client-1',
      phone: '+40722111222',
      name: 'Ana Client',
      email: 'ana@client.test',
      organizationId: 'org-1',
    },
  };

  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({ session: null });
    vi.clearAllMocks();
  });

  it('stores the authenticated client session and persists it under the app storage key', () => {
    useAuthStore.getState().setSession(session);

    expect(useAuthStore.getState().session).toEqual(session);

    const persistedPayload = JSON.parse(String(vi.mocked(localStorage.setItem).mock.lastCall?.[1]));
    expect(vi.mocked(localStorage.setItem).mock.lastCall?.[0]).toBe('taxi-client-session');
    expect(persistedPayload).toEqual({
      state: {
        session,
      },
      version: 0,
    });
  });

  it('clears the persisted session on logout', () => {
    useAuthStore.getState().setSession(session);
    useAuthStore.getState().clearSession();

    expect(useAuthStore.getState().session).toBeNull();

    const persistedPayload = JSON.parse(String(vi.mocked(localStorage.setItem).mock.lastCall?.[1]));
    expect(persistedPayload).toEqual({
      state: {
        session: null,
      },
      version: 0,
    });
  });
});
