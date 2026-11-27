import { z } from 'zod';
import { PLAN_TYPES } from '../constants/index.js';

const tenantSlugSchema = z
  .string()
  .trim()
  .min(2, 'Slug-ul organizației trebuie să aibă minim 2 caractere.')
  .max(120, 'Slug-ul organizației poate avea cel mult 120 de caractere.')
  .regex(/^[a-z0-9-]+$/, 'Slug-ul poate conține doar litere mici, cifre și cratimă.');

export const tenantBrandingSchema = z.object({
  displayName: z.string().trim().min(2, 'Numele afișat trebuie să aibă minim 2 caractere.').max(255),
  mark: z.string().trim().max(6, 'Monograma poate avea cel mult 6 caractere.').optional(),
  primaryColor: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, 'Culoarea principală trebuie să fie în format hex.').optional(),
  accentColor: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, 'Culoarea secundară trebuie să fie în format hex.').optional(),
  supportEmail: z.string().email('Adresa de suport nu este validă.').optional(),
  publicHost: z.string().trim().max(255, 'Host-ul public poate avea cel mult 255 de caractere.').optional(),
});

export const tenantFeatureFlagsSchema = z.object({
  multiTenant: z.boolean(),
  clientApp: z.boolean(),
  smartbill: z.boolean(),
  corporateBilling: z.boolean(),
  reports: z.boolean(),
  promoCodes: z.boolean(),
  selfServiceSignup: z.boolean(),
});

export const tenantSubscriptionSettingsSchema = z.object({
  billingCycle: z.enum(['MONTHLY', 'ANNUAL']),
  autoRenew: z.boolean(),
});

export const superAdminCommercialUpdateSchema = z.object({
  plan: z.enum(PLAN_TYPES),
  isActive: z.boolean(),
  billingEmail: z.string().email('Adresa de billing nu este validă.').optional(),
  stripeProrationBehavior: z.enum(['always_invoice', 'create_prorations', 'none']).optional(),
  branding: tenantBrandingSchema,
  featureFlags: tenantFeatureFlagsSchema,
  subscription: z.object({
    status: z.enum(['TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED']),
    billingCycle: z.enum(['MONTHLY', 'ANNUAL']),
    seatCount: z.coerce.number().int().min(1, 'Trebuie să existe cel puțin un seat.'),
    autoRenew: z.boolean(),
    renewsAt: z.string().datetime().optional(),
    trialEndsAt: z.string().datetime().optional(),
  }),
});

export const superAdminSubscriptionCheckoutSchema = z.object({
  returnUrl: z.string().url('URL-ul de întoarcere pentru Stripe Checkout nu este valid.'),
});

export const superAdminSubscriptionPortalSchema = z.object({
  returnUrl: z.string().url('URL-ul de întoarcere pentru Billing Portal nu este valid.'),
});

export const superAdminSubscriptionSyncSchema = z.object({
  checkoutSessionId: z.string().trim().min(1, 'Session id-ul Stripe nu este valid.').optional(),
  subscriptionId: z.string().trim().min(1, 'Subscription id-ul Stripe nu este valid.').optional(),
});

export const superAdminSubscriptionPreviewSchema = z.object({
  plan: z.enum(PLAN_TYPES),
  billingCycle: z.enum(['MONTHLY', 'ANNUAL']),
  seatCount: z.coerce.number().int().min(1, 'Trebuie să existe cel puțin un seat.'),
  autoRenew: z.boolean(),
  stripeProrationBehavior: z.enum(['always_invoice', 'create_prorations', 'none']).optional(),
});

export const tenantRegistrationSchema = z.object({
  organizationName: z.string().trim().min(2, 'Numele organizației trebuie să aibă minim 2 caractere.').max(255),
  organizationSlug: tenantSlugSchema,
  adminEmail: z.string().email('Adresa de email pentru administrator nu este validă.'),
  password: z.string().min(8, 'Parola trebuie să aibă minim 8 caractere.'),
  plan: z.enum(PLAN_TYPES).default('PRO'),
  billingEmail: z.string().email('Adresa de billing nu este validă.').optional(),
});

export const tenantSettingsUpdateSchema = z.object({
  branding: tenantBrandingSchema,
  featureFlags: tenantFeatureFlagsSchema,
  billingEmail: z.string().email('Adresa de billing nu este validă.').optional(),
  subscription: tenantSubscriptionSettingsSchema.optional(),
});

export type TenantRegistrationSchema = z.infer<typeof tenantRegistrationSchema>;
export type TenantSettingsUpdateSchema = z.infer<typeof tenantSettingsUpdateSchema>;
export type SuperAdminCommercialUpdateSchema = z.infer<typeof superAdminCommercialUpdateSchema>;
export type SuperAdminSubscriptionCheckoutSchema = z.infer<typeof superAdminSubscriptionCheckoutSchema>;
export type SuperAdminSubscriptionPortalSchema = z.infer<typeof superAdminSubscriptionPortalSchema>;
export type SuperAdminSubscriptionSyncSchema = z.infer<typeof superAdminSubscriptionSyncSchema>;
export type SuperAdminSubscriptionPreviewSchema = z.infer<typeof superAdminSubscriptionPreviewSchema>;
