import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '@/config/env';
import type { AccessTokenServicePort } from '@/modules/auth/domain/ports';
import type { AuthenticatedUser } from '@/types/models.types';

export const jwtAccessTokenService: AccessTokenServicePort = {
  sign(user: AuthenticatedUser) {
    return jwt.sign(user, env.JWT_SECRET, {
      expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    });
  },

  verify(token: string) {
    const payload = jwt.verify(token, env.JWT_SECRET);
    const roles = ['SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'DISPATCHER', 'FLEET_MANAGER', 'READ_ONLY', 'DRIVER'];

    if (
      typeof payload !== 'object' ||
      payload === null ||
      typeof payload.id !== 'string' ||
      typeof payload.email !== 'string' ||
      !roles.includes(payload.role as string) ||
      (payload.organizationId !== undefined && typeof payload.organizationId !== 'string')
    ) {
      throw new Error('Invalid access token payload.');
    }

    return payload as AuthenticatedUser;
  },
};
