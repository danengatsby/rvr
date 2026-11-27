import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ClientAuthSession } from '@taxi/shared';

type AuthState = {
  session: ClientAuthSession | null;
  setSession: (session: ClientAuthSession) => void;
  clearSession: () => void;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      setSession: (session) => set({ session }),
      clearSession: () => set({ session: null }),
    }),
    {
      name: 'taxi-client-session',
    }
  )
);
