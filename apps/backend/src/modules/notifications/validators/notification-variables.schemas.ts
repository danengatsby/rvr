import { z } from 'zod';

/**
 * Base schema for all email variables
 * Every email template must define its required and optional variables
 */
const baseEmailVariables = z.object({}).strict();

/**
 * Driver welcome email variables
 */
export const driverWelcomeVarsSchema = baseEmailVariables.extend({
  firstName: z.string().min(1, 'firstName is required').optional(),
  loginUrl: z.string().url('loginUrl must be a valid URL').optional(),
  tempPassword: z.string().min(1, 'tempPassword must not be empty').optional(),
}).strict();

export type DriverWelcomeVars = z.infer<typeof driverWelcomeVarsSchema>;

/**
 * Driver pending review email variables
 */
export const driverPendingReviewVarsSchema = baseEmailVariables.extend({
  driverName: z.string().min(1, 'driverName is required').optional(),
  reviewUrl: z.string().url('reviewUrl must be a valid URL').optional(),
}).strict();

export type DriverPendingReviewVars = z.infer<typeof driverPendingReviewVarsSchema>;

/**
 * Driver approved email variables
 */
export const driverApprovedVarsSchema = baseEmailVariables.extend({
  firstName: z.string().min(1, 'firstName is required').optional(),
  loginUrl: z.string().url('loginUrl must be a valid URL').optional(),
}).strict();

export type DriverApprovedVars = z.infer<typeof driverApprovedVarsSchema>;

/**
 * Driver rejected email variables
 */
export const driverRejectedVarsSchema = baseEmailVariables.extend({
  firstName: z.string().min(1, 'firstName is required').optional(),
  reason: z.string().min(1, 'reason must not be empty').optional(),
}).strict();

export type DriverRejectedVars = z.infer<typeof driverRejectedVarsSchema>;

/**
 * Payment receipt email variables
 */
export const paymentReceiptVarsSchema = baseEmailVariables.extend({
  firstName: z.string().min(1, 'firstName is required').optional(),
  amount: z.string().regex(/^\d+(\.\d{2})?$/, 'amount must be a valid decimal').optional(),
  currency: z.string().length(3, 'currency must be 3 characters').optional(),
  rideId: z.string().min(1, 'rideId must not be empty').optional(),
  receiptUrl: z.string().url('receiptUrl must be a valid URL').optional(),
  date: z.string().datetime().optional(),
}).strict();

export type PaymentReceiptVars = z.infer<typeof paymentReceiptVarsSchema>;

/**
 * Operational message email variables
 */
export const operationalMessageVarsSchema = baseEmailVariables.extend({
  subject: z.string().min(1, 'subject is required').optional(),
  body: z.string().min(1, 'body is required').optional(),
}).strict();

export type OperationalMessageVars = z.infer<typeof operationalMessageVarsSchema>;

/**
 * Union of all email variable types
 */
export type AllEmailVariables =
  | DriverWelcomeVars
  | DriverPendingReviewVars
  | DriverApprovedVars
  | DriverRejectedVars
  | PaymentReceiptVars
  | OperationalMessageVars;

/**
 * Schema map for email templates - use this to validate variables by template ID
 */
export const emailVariablesSchemaMap = {
  'driver-welcome': driverWelcomeVarsSchema,
  'driver-pending-review': driverPendingReviewVarsSchema,
  'driver-approved': driverApprovedVarsSchema,
  'driver-rejected': driverRejectedVarsSchema,
  'payment-receipt': paymentReceiptVarsSchema,
  'operational-message': operationalMessageVarsSchema,
} as const;

/**
 * Safe email variables validator
 * Validates and returns typed variables for a specific email template
 */
export const validateEmailVars = <T extends keyof typeof emailVariablesSchemaMap>(
  template: T,
  vars: Record<string, unknown> = {}
): AllEmailVariables => {
  const schema = emailVariablesSchemaMap[template];
  return schema.parse(vars);
};

/**
 * Safe email variables validator with error handling
 * Returns validation result with error messages if validation fails
 */
export const tryValidateEmailVars = <T extends keyof typeof emailVariablesSchemaMap>(
  template: T,
  vars: Record<string, unknown> = {}
): 
  | { ok: true; data: AllEmailVariables }
  | { ok: false; errors: Record<string, string[]> } => {
  const schema = emailVariablesSchemaMap[template];
  const result = schema.safeParse(vars);
  
  if (result.success) {
    return { ok: true, data: result.data };
  }
  
  const errors = result.error.flatten().fieldErrors;
  return { ok: false, errors: errors as Record<string, string[]> };
};

/**
 * SMS variable schemas
 */
const baseSmsVariables = z.object({}).strict();

export const smsSmsVerificationVarsSchema = baseSmsVariables.extend({
  code: z.string().regex(/^\d{6}$/, 'code must be a 6-digit number'),
  expiryMinutes: z.number().int().positive().optional(),
}).strict();

export type SmsSmsVerificationVars = z.infer<typeof smsSmsVerificationVarsSchema>;

export const smsVariablesSchemaMap = {
  'sms-verification': smsSmsVerificationVarsSchema,
} as const;

export const validateSmsVars = <T extends keyof typeof smsVariablesSchemaMap>(
  template: T,
  vars: Record<string, unknown> = {}
): SmsSmsVerificationVars => {
  const schema = smsVariablesSchemaMap[template];
  return schema.parse(vars);
};
