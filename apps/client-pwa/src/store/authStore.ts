import { create } from 'zustand';
import type { ClientAuthSession } from '@taxi/shared';

type AuthState = {
  status: 'bootstrapping' | 'authenticated' | 'anonymous';
  session: ClientAuthSession | null;
  setSession: (session: ClientAuthSession) => void;
  clearSession: () => void;
  completeBootstrap: () => void;
};

export const useAuthStore = create<AuthState>()((set) => ({
  status: 'bootstrapping',
  session: null,
  setSession: (session) => set({ status: 'authenticated', session }),
  clearSession: () => set({ status: 'anonymous', session: null }),
  completeBootstrap: () => set((state) => ({ status: state.session ? 'authenticated' : 'anonymous' })),
}));
