import bcrypt from 'bcryptjs';
import type { PasswordHasherPort } from '@/modules/auth/domain/ports';

export const bcryptPasswordHasherAdapter: PasswordHasherPort = {
  compare: (plainText, hash) => bcrypt.compare(plainText, hash),
  hash: (plainText) => bcrypt.hash(plainText, 12),
};
