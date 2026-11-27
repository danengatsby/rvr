import type { PropsWithChildren } from 'react';
import { useEffect } from 'react';
import { apiService } from '@/services/api';
import { useAuthStore } from '@/store/authStore';

const legacyAuthStorageKey = 'taxi-auth';

export const AuthBootstrap = ({ children }: PropsWithChildren) => {
  const status = useAuthStore((state) => state.status);
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.clearSession);
  const completeBootstrap = useAuthStore((state) => state.completeBootstrap);

  useEffect(() => {
    let isActive = true;

    try {
      window.localStorage.removeItem(legacyAuthStorageKey);
    } catch {
      // Ignore storage cleanup errors and continue with cookie-based bootstrap.
    }

    void (async () => {
      try {
        const session = await apiService.restoreSession();

        if (!isActive) {
          return;
        }

        if (session) {
          setSession(session);
        } else {
          clearSession();
        }
      } finally {
        if (isActive) {
          completeBootstrap();
        }
      }
    })();

    return () => {
      isActive = false;
    };
  }, [clearSession, completeBootstrap, setSession]);

  if (status === 'bootstrapping') {
    return <div className="empty-state">Se inițializează sesiunea...</div>;
  }

  return children;
};
