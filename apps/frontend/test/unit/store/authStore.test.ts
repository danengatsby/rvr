import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore } from '@/store/authStore';

const initialState = useAuthStore.getState();

describe('auth store', () => {
  beforeEach(() => {
    useAuthStore.setState(initialState, true);
  });

  it('starts in bootstrapping mode without a persisted session', () => {
    expect(useAuthStore.getState()).toMatchObject({
      status: 'bootstrapping',
      user: null,
      accessToken: null,
    });
  });

  it('stores the session only in memory', () => {
    useAuthStore.getState().setSession({
      accessToken: 'session-token',
      user: {
        id: 'user-1',
        email: 'operator@taxi.local',
        role: 'ADMIN',
        organizationPlan: 'PRO',
      },
    });

    expect(useAuthStore.getState()).toMatchObject({
      status: 'authenticated',
      accessToken: 'session-token',
      user: {
        id: 'user-1',
        organizationPlan: 'PRO',
      },
    });
  });

  it('clears the session and marks the store anonymous', () => {
    useAuthStore.getState().setSession({
      accessToken: 'session-token',
      user: {
        id: 'user-1',
        email: 'operator@taxi.local',
        role: 'ADMIN',
        organizationPlan: 'PRO',
      },
    });

    useAuthStore.getState().clearSession();

    expect(useAuthStore.getState()).toMatchObject({
      status: 'anonymous',
      user: null,
      accessToken: null,
    });
  });
});
