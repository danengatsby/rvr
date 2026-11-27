import type { AuthenticatedUser, UserRecord } from '@/types/models.types';

export interface AuthUserRepositoryPort {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  updateLastLogin(id: string): Promise<UserRecord>;
  updatePasswordHash(id: string, passwordHash: string): Promise<UserRecord>;
}

export interface PasswordHasherPort {
  compare(plainText: string, hash: string): Promise<boolean>;
  hash(plainText: string): Promise<string>;
}

export interface AccessTokenServicePort {
  sign(user: AuthenticatedUser): string;
  verify(token: string): AuthenticatedUser;
}

export interface RefreshTokenStorePort {
  issue(userId: string): Promise<string>;
  resolve(token: string): Promise<{ token: string; userId: string } | null>;
  rotate(token: string): Promise<{ refreshToken: string; userId: string } | null>;
  revoke(token?: string): Promise<void>;
  revokeAllForUser(userId: string): Promise<void>;
}
