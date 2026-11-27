import type { ChangePasswordSchema } from '@taxi/shared';
import { AuthUserNotFoundError, InvalidCredentialsError } from '@/modules/auth/domain/auth.errors';
import type { AuthUserRepositoryPort, PasswordHasherPort, RefreshTokenStorePort } from '@/modules/auth/domain/ports';
import { err, ok, type Result } from '@/shared/domain/result';

type ChangePasswordDependencies = {
  userRepository: AuthUserRepositoryPort;
  passwordHasher: PasswordHasherPort;
  refreshTokenStore: RefreshTokenStorePort;
};

export const createChangePasswordUseCase = ({
  userRepository,
  passwordHasher,
  refreshTokenStore,
}: ChangePasswordDependencies) => ({
  async execute(
    userId: string,
    payload: ChangePasswordSchema
  ): Promise<Result<{ success: true }, AuthUserNotFoundError | InvalidCredentialsError>> {
    const user = await userRepository.findById(userId);
    if (!user) {
      return err(new AuthUserNotFoundError(userId));
    }

    const currentPasswordMatches = await passwordHasher.compare(payload.currentPassword, user.passwordHash);
    if (!currentPasswordMatches) {
      return err(new InvalidCredentialsError());
    }

    const passwordHash = await passwordHasher.hash(payload.password);
    await userRepository.updatePasswordHash(userId, passwordHash);
    await refreshTokenStore.revokeAllForUser(userId);

    return ok({ success: true as const });
  },
});
