import { useMutation } from '@tanstack/react-query';
import type { LoginPayload } from '@taxi/shared';
import { apiService } from '@/services/api';
import { clearBufferedLocations } from '@/pwa/storage';
import { clearDriverServiceWorkerQueues, syncDriverServiceWorkerAccessToken } from '@/pwa/service-worker';
import { useAuthStore } from '@/store/authStore';

export const useAuth = () => {
  const status = useAuthStore((state) => state.status);
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.clearSession);
  const user = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);

  const loginMutation = useMutation({
    mutationFn: (payload: LoginPayload) => apiService.login(payload),
    onSuccess: (session) => {
      setSession(session);
    },
  });
  const demoDriverLoginMutation = useMutation({
    mutationFn: () => apiService.demoDriverLogin(),
    onSuccess: (session) => {
      setSession(session);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiService.logout(),
    onSettled: () => {
      clearBufferedLocations();
      void clearDriverServiceWorkerQueues();
      void syncDriverServiceWorkerAccessToken(null);
      clearSession();
    },
  });

  return {
    status,
    user,
    accessToken,
    isAuthenticated: status === 'authenticated' && Boolean(user),
    isBootstrapping: status === 'bootstrapping',
    login: loginMutation.mutateAsync,
    demoDriverLogin: demoDriverLoginMutation.mutateAsync,
    isLoggingIn: loginMutation.isPending,
    isDemoDriverLoggingIn: demoDriverLoginMutation.isPending,
    logout: logoutMutation.mutateAsync,
    isLoggingOut: logoutMutation.isPending,
  };
};
