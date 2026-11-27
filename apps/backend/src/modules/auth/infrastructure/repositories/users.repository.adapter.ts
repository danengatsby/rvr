import type { AuthUserRepositoryPort } from '@/modules/auth/domain/ports';
import { prismaBaseClient } from '@/prisma/client';
import { mapUserRecord, userSelectFields } from '@/repositories/mappers';
import { usersRepository } from '@/repositories/users.repository';

export const authUserRepositoryAdapter: AuthUserRepositoryPort = {
  findByEmail: (email) => usersRepository.findByEmail(email),
  async findById(id) {
    const superAdmin = await prismaBaseClient.user.findFirst({
      where: { id, role: 'SUPER_ADMIN' },
      select: userSelectFields,
    });
    return superAdmin ? mapUserRecord(superAdmin) : usersRepository.findById(id);
  },
  updateLastLogin: (id) => usersRepository.updateLastLogin(id),
  updatePasswordHash: (id, passwordHash) => usersRepository.updatePasswordHash(id, passwordHash),
};
