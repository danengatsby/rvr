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

  it('stores the authenticated client session in memory only', () => {
    useAuthStore.getState().setSession(session);

    expect(useAuthStore.getState().session).toEqual(session);
    expect(vi.mocked(localStorage.setItem)).not.toHaveBeenCalled();
  });

  it('clears the in-memory session on logout', () => {
    useAuthStore.getState().setSession(session);
    useAuthStore.getState().clearSession();

    expect(useAuthStore.getState().session).toBeNull();
    expect(vi.mocked(localStorage.setItem)).not.toHaveBeenCalled();
  });
});
