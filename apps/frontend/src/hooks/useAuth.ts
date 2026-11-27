import { useMutation } from '@tanstack/react-query';
import { apiService } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import type { LoginPayload } from '@/types/auth.types';
import type { TenantRegistrationInput } from '@taxi/shared';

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
  const demoLoginMutation = useMutation({
    mutationFn: () => apiService.demoLogin(),
    onSuccess: (session) => {
      setSession(session);
    },
  });
  const registerOrganizationMutation = useMutation({
    mutationFn: (payload: TenantRegistrationInput) => apiService.registerOrganization(payload),
    onSuccess: (session) => {
      setSession(session);
    },
  });
  const logoutMutation = useMutation({
    mutationFn: () => apiService.logout(),
    onSettled: () => {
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
    demoLogin: demoLoginMutation.mutateAsync,
    registerOrganization: registerOrganizationMutation.mutateAsync,
    isLoggingIn: loginMutation.isPending,
    isDemoLoggingIn: demoLoginMutation.isPending,
    isRegisteringOrganization: registerOrganizationMutation.isPending,
    logout: logoutMutation.mutateAsync,
    isLoggingOut: logoutMutation.isPending,
  };
};
