import type { RefreshTokenStorePort } from '@/modules/auth/domain/ports';

export const createLogoutUseCase = (refreshTokenStore: RefreshTokenStorePort) => ({
  async execute(refreshToken?: string) {
    await refreshTokenStore.revoke(refreshToken);

    return {
      success: true,
    };
  },
});
