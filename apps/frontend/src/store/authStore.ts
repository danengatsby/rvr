import { create } from 'zustand';
import type { AuthSession, AuthUser } from '@/types/auth.types';

type AuthStatus = 'bootstrapping' | 'authenticated' | 'anonymous';

type AuthState = {
  status: AuthStatus;
  user: AuthUser | null;
  accessToken: string | null;
  setSession: (session: AuthSession) => void;
  clearSession: () => void;
  completeBootstrap: () => void;
};

export const useAuthStore = create<AuthState>()((set) => ({
  status: 'bootstrapping',
  user: null,
  accessToken: null,
  setSession: (session) =>
    set({
      status: 'authenticated',
      user: session.user,
      accessToken: session.accessToken,
    }),
  clearSession: () =>
    set({
      status: 'anonymous',
      user: null,
      accessToken: null,
    }),
  completeBootstrap: () =>
    set((state) => ({
      status: state.user ? 'authenticated' : 'anonymous',
    })),
}));
