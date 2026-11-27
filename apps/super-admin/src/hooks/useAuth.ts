import { useMutation } from '@tanstack/react-query';
import type { LoginPayload } from '@taxi/shared';
import { apiService } from '@/services/api';
import { useAuthStore } from '@/store/authStore';

export const useAuth = () => {
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.clearSession);

  const loginMutation = useMutation({
    mutationFn: (payload: LoginPayload) => apiService.login(payload),
    onSuccess: setSession,
  });

  const demoLoginMutation = useMutation({
    mutationFn: () => apiService.demoSuperAdminLogin(),
    onSuccess: setSession,
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiService.logout(),
    onSettled: clearSession,
  });

  return {
    status,
    user,
    isAuthenticated: status === 'authenticated' && Boolean(user),
    isBootstrapping: status === 'bootstrapping',
    login: loginMutation.mutateAsync,
    demoLogin: demoLoginMutation.mutateAsync,
    logout: logoutMutation.mutateAsync,
    isLoggingIn: loginMutation.isPending,
    isDemoLoggingIn: demoLoginMutation.isPending,
    isLoggingOut: logoutMutation.isPending,
  };
};
