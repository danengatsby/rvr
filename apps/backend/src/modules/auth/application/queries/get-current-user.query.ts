import { AuthUserNotFoundError } from '@/modules/auth/domain/auth.errors';
import type { AuthUserRepositoryPort } from '@/modules/auth/domain/ports';
import { err, ok, type Result } from '@/shared/domain/result';
import type { AuthenticatedUser } from '@/types/models.types';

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

export const createGetCurrentUserQuery = (userRepository: AuthUserRepositoryPort) => ({
  async execute(userId: string): Promise<Result<AuthenticatedUser, AuthUserNotFoundError>> {
    const user = await userRepository.findById(userId);
    if (!user) {
      return err(new AuthUserNotFoundError(userId));
    }

    return ok(sanitizeUser(user));
  },
});
