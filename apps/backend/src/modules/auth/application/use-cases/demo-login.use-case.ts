import { DemoLoginDisabledError, DemoUserNotFoundError, UserInactiveError } from '@/modules/auth/domain/auth.errors';
import type { AccessTokenServicePort, AuthUserRepositoryPort, RefreshTokenStorePort } from '@/modules/auth/domain/ports';
import { err, ok, type Result } from '@/shared/domain/result';
import type { AuthenticatedUser } from '@/types/models.types';

type DemoLoginDependencies = {
  userRepository: AuthUserRepositoryPort;
  accessTokenService: AccessTokenServicePort;
  refreshTokenStore: RefreshTokenStorePort;
};

type DemoLoginOptions = {
  enabled: boolean;
  demoEmail: string;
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

export const createDemoLoginUseCase = ({
  userRepository,
  accessTokenService,
  refreshTokenStore,
}: DemoLoginDependencies) => ({
  async execute({
    enabled,
    demoEmail,
  }: DemoLoginOptions): Promise<
    Result<
      { accessToken: string; refreshToken: string; user: AuthenticatedUser },
      DemoLoginDisabledError | DemoUserNotFoundError | UserInactiveError
    >
  > {
    if (!enabled) {
      return err(new DemoLoginDisabledError());
    }

    const user = await userRepository.findByEmail(demoEmail);

    if (!user) {
      return err(new DemoUserNotFoundError(demoEmail));
    }

    if (!user.isActive) {
      return err(new UserInactiveError());
    }

    const updatedUser = await userRepository.updateLastLogin(user.id);
    const authenticatedUser = sanitizeUser(updatedUser);
    const refreshToken = await refreshTokenStore.issue(updatedUser.id);

    return ok({
      accessToken: accessTokenService.sign(authenticatedUser),
      refreshToken,
      user: authenticatedUser,
    });
  },
});
