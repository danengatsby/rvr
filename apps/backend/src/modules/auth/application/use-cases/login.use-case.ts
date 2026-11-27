import type { LoginSchema } from '@taxi/shared';
import { InvalidCredentialsError, UserInactiveError } from '@/modules/auth/domain/auth.errors';
import type {
  AccessTokenServicePort,
  AuthUserRepositoryPort,
  PasswordHasherPort,
  RefreshTokenStorePort,
} from '@/modules/auth/domain/ports';
import { err, ok, type Result } from '@/shared/domain/result';
import type { AuthenticatedUser } from '@/types/models.types';

type LoginDependencies = {
  userRepository: AuthUserRepositoryPort;
  passwordHasher: PasswordHasherPort;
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

export const createLoginUseCase = ({
  userRepository,
  passwordHasher,
  accessTokenService,
  refreshTokenStore,
}: LoginDependencies) => ({
  async execute(
    payload: LoginSchema
  ): Promise<Result<{ accessToken: string; refreshToken: string; user: AuthenticatedUser }, InvalidCredentialsError | UserInactiveError>> {
    const user = await userRepository.findByEmail(payload.email);

    if (!user) {
      return err(new InvalidCredentialsError());
    }

    const passwordMatches = await passwordHasher.compare(payload.password, user.passwordHash);
    if (!passwordMatches) {
      return err(new InvalidCredentialsError());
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
