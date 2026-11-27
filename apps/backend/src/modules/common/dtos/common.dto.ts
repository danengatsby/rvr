import { z } from 'zod';

/**
 * Common DTOs for API request validation
 * These replace unsafe Record<string, unknown> payloads in service methods
 */

/**
 * Pagination DTO for list endpoints
 */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
  sortBy: z.string().optional(),
  order: z.enum(['asc', 'desc']).default('asc'),
}).strict();

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/**
 * Filter base DTO
 */
export const filterBaseSchema = z.object({
  search: z.string().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
}).strict();

export type FilterBase = z.infer<typeof filterBaseSchema>;

/**
 * Common error response DTO
 */
export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    statusCode: z.number().int(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
}).strict();

export type ErrorResponse = z.infer<typeof errorResponseSchema>;

/**
 * Success response wrapper DTO
 */
export const successResponseSchema = z.object({
  data: z.unknown(),
  meta: z.object({
    timestamp: z.string().datetime(),
    requestId: z.string(),
  }).optional(),
}).strict();

export type SuccessResponse = z.infer<typeof successResponseSchema>;

/**
 * Paginated response DTO
 */
export const paginatedResponseSchema = z.object({
  data: z.array(z.unknown()),
  pagination: z.object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    pages: z.number().int(),
  }),
  meta: z.object({
    timestamp: z.string().datetime(),
    requestId: z.string(),
  }).optional(),
}).strict();

export type PaginatedResponse = z.infer<typeof paginatedResponseSchema>;

/**
 * Validation result DTO for request validation
 */
export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; errors: Record<string, string[]> };

/**
 * Helper to validate and return result
 */
export const validateRequest = <T extends z.ZodTypeAny>(
  schema: T,
  data: unknown
): ValidationResult<z.infer<T>> => {
  const result = schema.safeParse(data);
  
  if (result.success) {
    return { ok: true, data: result.data };
  }
  
  const errors = result.error.flatten().fieldErrors;
  return { ok: false, errors: errors as Record<string, string[]> };
};

/**
 * Helper to validate and throw on error
 */
export const validateRequestOrThrow = <T extends z.ZodTypeAny>(
  schema: T,
  data: unknown
): z.infer<T> => {
  return schema.parse(data);
};
