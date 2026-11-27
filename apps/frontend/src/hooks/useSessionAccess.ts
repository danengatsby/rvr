import { useAuthStore } from '@/store/authStore';
import { resolveSessionAccess } from '@/utils/sessionAccess';

export const useSessionAccess = () => {
  const user = useAuthStore((state) => state.user);
  const access = resolveSessionAccess(user);

  return {
    user,
    ...access,
  };
};
