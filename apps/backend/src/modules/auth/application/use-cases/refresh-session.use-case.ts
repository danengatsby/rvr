import { AuthUserNotFoundError, RefreshTokenInvalidError, RefreshTokenMissingError } from '@/modules/auth/domain/auth.errors';
import type { AccessTokenServicePort, AuthUserRepositoryPort, RefreshTokenStorePort } from '@/modules/auth/domain/ports';
import { err, ok, type Result } from '@/shared/domain/result';
import type { AuthenticatedUser } from '@/types/models.types';

type RefreshSessionDependencies = {
  userRepository: AuthUserRepositoryPort;
  accessTokenService: AccessTokenServicePort;
  refreshTokenStore: RefreshTokenStorePort;
};

const sanitizeUser = (user: {
  id: string;
  email: string;
  role: AuthenticatedUser['role'];
  organizationId?: AuthenticatedUser['organizationId'];
  organizationName?: AuthenticatedUser['organizationName'];
  organizationSlug?: AuthenticatedUser['organizationSlug'];
  organizationPlan?: AuthenticatedUser['organizationPlan'];
}): AuthenticatedUser => ({
  id: user.id,
  email: user.email,
  role: user.role,
  organizationId: user.organizationId,
  organizationName: user.organizationName,
  organizationSlug: user.organizationSlug,
  organizationPlan: user.organizationPlan,
});

export const createRefreshSessionUseCase = ({
  userRepository,
  accessTokenService,
  refreshTokenStore,
}: RefreshSessionDependencies) => ({
  async execute(
    refreshToken?: string
  ): Promise<Result<{ accessToken: string; refreshToken: string; user: AuthenticatedUser }, RefreshTokenMissingError | RefreshTokenInvalidError | AuthUserNotFoundError>> {
    if (!refreshToken) {
      return err(new RefreshTokenMissingError());
    }

    const session = await refreshTokenStore.rotate(refreshToken);
    if (!session) {
      return err(new RefreshTokenInvalidError());
    }

    const user = await userRepository.findById(session.userId);
    if (!user || !user.isActive) {
      await refreshTokenStore.revoke(session.refreshToken);
      return err(new AuthUserNotFoundError(session.userId));
    }

    const authenticatedUser = sanitizeUser(user);

    return ok({
      accessToken: accessTokenService.sign(authenticatedUser),
      refreshToken: session.refreshToken,
      user: authenticatedUser,
    });
  },
});
