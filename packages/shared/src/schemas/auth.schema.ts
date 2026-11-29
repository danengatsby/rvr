import { z } from 'zod';
import { blankToUndefined } from './ride.schema.js';

const isBcryptPasswordLengthValid = (password: string) => new TextEncoder().encode(password).length <= 72;

export const loginSchema = z.object({
  email: z.string().email('Adresa de email nu este validă.'),
  password: z
    .string()
    .min(8, 'Parola trebuie să aibă minim 8 caractere.')
    .refine(isBcryptPasswordLengthValid, 'Parola poate avea cel mult 72 de octeți UTF-8.'),
  organizationSlug: z.preprocess(
    blankToUndefined,
    z
      .string()
      .trim()
      .toLowerCase()
      .min(2, 'Codul organizației trebuie să aibă minim 2 caractere.')
      .max(120, 'Codul organizației poate avea cel mult 120 de caractere.')
      .regex(/^[a-z0-9-]+$/, 'Codul organizației poate conține doar litere, cifre și cratimă.')
      .optional()
  ),
});

export const changePasswordSchema = z.object({
  currentPassword: z
    .string()
    .min(8, 'Parola actuală trebuie să aibă minim 8 caractere.')
    .refine(isBcryptPasswordLengthValid, 'Parola poate avea cel mult 72 de octeți UTF-8.'),
  password: z
    .string()
    .min(8, 'Parola trebuie să aibă minim 8 caractere.')
    .refine(isBcryptPasswordLengthValid, 'Parola poate avea cel mult 72 de octeți UTF-8.'),
});

export type LoginSchema = z.infer<typeof loginSchema>;
export type ChangePasswordSchema = z.infer<typeof changePasswordSchema>;
