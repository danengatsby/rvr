import { jwtAccessTokenService } from '@/modules/auth/infrastructure/security/jwt-access-token.service';

export const authService = {
  verifyAccessToken(token: string) {
    return jwtAccessTokenService.verify(token);
  },
};
