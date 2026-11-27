# TypeScript Type Safety Analysis - Backend Codebase

**Analysis Date:** March 24, 2026  
**Scope:** `/var/www/taxi/apps/backend/src/`

---

## Executive Summary

The backend codebase has a **mixed type safety posture**. While core domain types are well-defined (domain errors, models), there are **significant patterns of unsafe typing practices** that reduce compile-time safety and increase runtime risks. The main culprits are:

- **79 occurrences** of `Record<string, unknown>` for flexible data structures
- **14 occurrences** of `unknown` type parameters (mainly in error handling)
- **Multiple casting patterns** using `as Record<string, unknown>` without validation
- **Missing type narrowing** in async handlers and validators
- **Implicit middleware/request types** relying on Express Request extensions

---

## 1. Current Type Safety Issues

### 1.1 `Record<string, unknown>` Usage (79 occurrences)

**Problem:** Used extensively for flexible data that could be strongly typed.

**Locations:**
- `services/notifications.service.ts` - Email/SMS template variables
- `services/web-push.service.ts` - Web push notification data
- `repositories/notifications.repository.ts` - Notification data fields
- `modules/organizations/organizations.service.ts` - Organization settings
- `prisma/middleware.ts` - Prisma query arguments
- `shared/outbox/domain-events.ts` - Email/SMS event payloads
- `modules/notifications/templates/*.ts` - Template rendering variables

**Impact:** Cannot validate data structure at compile time. Template variables could be missing required keys.

**Example:**
```typescript
// Current (unsafe)
vars?: Record<string, unknown>;  // What keys are actually needed?

// Should be (safe)
vars?: Record<EmailTemplateVariableKey, string | number | boolean>;
```

### 1.2 `unknown` Catch Blocks (14 occurrences)

**Problem:** Error handling doesn't assert error types before accessing properties.

**Locations:**
- `services/storage.service.ts:63-68` - S3 error handling
- `services/geo-config.service.ts:139` - Config parsing errors
- `services/maps.service.ts:146-147` - Google Maps API error handling
- `websocket/auth.ts:67-68` - Socket auth error handling
- `websocket/handlers/dispatch.handler.ts:87-90` - Driver status update errors
- `jobs/workers/outbox.worker.ts:54` - Outbox relay worker errors

**Pattern:**
```typescript
// Current (unsafe)
catch (error) {
  // error is 'unknown' - accessing .message, .code is unsafe
  next(error instanceof Error ? error : new Error('...'));
}
```

**Risk:** Could throw at runtime if error has different structure than expected.

### 1.3 `any` and Implicit Casts

**Occurrences:**
- `services/maps.service.ts:53` - `response.json() as Promise<Record<string, any>>`
- `repositories/mappers.ts:35` - `value as Record<string, unknown>` without validation
- `prisma/middleware.ts:29` - `client as unknown as Record<string, ...>`
- `prisma/tenant-isolation.middleware.ts:42` - `value as Record<string, unknown>`
- `modules/organizations/organizations.service.ts:48` - `organization.settings as Record<string, unknown>`
- `modules/audit/presentation/audit.controller.ts:38-39` - `entry.oldData as Record<...>`

**Pattern:**
```typescript
// Unsafe pattern found in multiple places
const toRecord = (value: unknown) => 
  (value && typeof value === 'object' ? (value as Record<string, unknown>) : null);
```

**Problem:** Casts without type guards. No runtime validation of actual structure.

### 1.4 Missing Type Annotations in Handlers

**Locations:**
- `modules/driver-app/driver-app.service.ts:128, 152, 194, 211` - `payload: unknown` parameters
- `websocket/handlers/location.handler.ts:28` - `payload: Partial<LocationPayload>` without validation

**Pattern:**
```typescript
// Current (unsafe)
async publishLocation(userId: string, payload: unknown) {
  // No validation that payload.lat, payload.lng exist
}
```

---

## 2. Type Definitions Organization & Quality

### 2.1 Current Structure

**Location:** `/var/www/taxi/apps/backend/src/types/`

**Files:**
- `models.types.ts` - **Primary type definitions** (minimal content, mostly re-exports from shared)
- `express.d.ts` - **Express augmentation** (basic implementation)

**Quality Issues:**
1. **Centralized but minimal** - Only 2 files, should be more organized
2. **Re-exports from shared** - `export type * from '@taxi/shared'` shows heavy reliance on monorepo shared types
3. **Missing domain types** - Service-specific types scattered across modules
4. **No validation schemas adjacent to types** - Types exist but corresponding Zod/validation schemas are in different locations

### 2.2 Type Definition Patterns Found

**Well-Typed:**
```typescript
// Good example from mappers.ts
type UserEntity = Prisma.UserGetPayload<{ select: typeof userSelect }>;
type DriverEntity = Prisma.DriverGetPayload<{ include: typeof driverInclude }>;
// Derives types from Prisma validators
```

**Under-Typed:**
```typescript
// From organizations.service.ts - generic catch-all
type OrganizationWriteInput = {
  settings?: Record<string, unknown>;  // Should be typed
};

// From driver-app.service.ts - no type validation
async publishLocation(userId: string, payload: unknown)
```

### 2.3 Missing Domain Type Files

**Should exist but are scattered:**
- Notification types (template IDs, payload shapes)
- Payment-related types (Stripe webhook events, payment states)
- Location batch types
- WebSocket payload types
- Pricing rule condition types

---

## 3. Error Handling Patterns & Types

### 3.1 Domain Error Hierarchy (Well-Designed ✓)

**Location:** `/var/www/taxi/apps/backend/src/shared/domain/domain.error.ts`

**Structure:**
```typescript
DomainError (base)
├── DomainValidationError
├── NotFoundError
├── UnauthorizedError  
├── ForbiddenError
├── ConflictError
├── UnprocessableEntityError
└── ServiceUnavailableError
```

**Quality:** ✓ Excellent. Each error includes:
- Message
- Code (for API responses)
- Status code
- Proper inheritance

### 3.2 Error Handling Anti-Patterns Found

**Issue 1: Generic error messages**
```typescript
// From web-push.service.ts:46
error instanceof Error ? error.message : 'Unknown relay error'
```
- Loses error type information
- Makes debugging harder
- No structured error codes

**Issue 2: Unsafe error narrowing in catch blocks**
```typescript
// From storage.service.ts:63-68
catch (error) {
  const errorName = error instanceof Error ? error.name : undefined;
  const statusCode = (error.$metadata as { httpStatusCode?: number }).httpStatusCode;
  // Assumes error might have $metadata - not type-safe
}
```

**Issue 3: Unconditional error tunneling**
```typescript
// From multiple controllers
catch (error) {
  next(error);  // Assumes error will be caught by middleware
}
```
- No validation that error is DomainError
- Generic server errors might leak details

### 3.3 Missing Error Patterns

- No `TimeoutError` type for timeout scenarios
- No `RateLimitError` type
- No `DataIntegrityError` for constraint violations
- No structured error context/metadata

---

## 4. Repository/Service Layer Type Patterns

### 4.1 Repository Pattern Quality

**Example: DriversRepository**

**Good aspects:**
```typescript
async findById(id: string, db: DatabaseClient = prisma): Promise<DriverRecord | null>
async findMany(page = 1, pageSize = 10): Promise<{
  items: DriverRecord[];
  total: number;
  page: number;
  pageSize: number;
}>
```

**Issues:**
- Database client parameter has no type constraint
- `DatabaseClient` type is loosely imported
- No typed query builder pattern

### 4.2 Service Layer Type Issues

**From `driver-app.service.ts`:**
```typescript
// Missing: type validation before use
async publishLocation(userId: string, payload: unknown) {
  // No parse/validate before accessing properties
}

async publishLocationBatch(userId: string, payload: unknown) {
  // ditto
}

async deletePushSubscription(userId: string, payload: unknown) {
  // ditto
}
```

**Better pattern found:**
```typescript
// In driver-app.service.ts - Zod used elsewhere
const pushSubscriptionSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

// But NOT used in error-prone `publishLocation` method
```

### 4.3 Mapper Functions - Inconsistent Safety

**From `repositories/mappers.ts`:**

**Safe mapper:**
```typescript
const toNumber = (value: Prisma.Decimal | number | null | undefined) => {
  if (value === null || value === undefined) {
    return 0;
  }
  return Number(value);
};
```

**Unsafe mapper:**
```typescript
const toRecord = (value: unknown) => 
  (value && typeof value === 'object' ? (value as Record<string, unknown>) : null);
```

---

## 5. API Validation & Type Definitions

### 5.1 Zod Validation Coverage

**Well-covered modules:**
- `driver-app.service.ts` - Has schemas for location, push subscription
- `config/env.ts` - Comprehensive environment validation
- `pricing-engine.service.ts` - Has `PricingRuleConditions` type

**Under-covered:**
- Email/SMS service - `vars?: Record<string, unknown>` no validation
- WebSocket handlers - Manual type checks instead of schema validation
- Audit controller - Data casting without validation

### 5.2 WebSocket Validation Patterns

**Good:**
```typescript
const isValidCoordinate = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
```

**Bad:**
```typescript
socket.on('notifications:subscribe', (payloadOrAcknowledge?: unknown, acknowledge?: ...) => {
  // No validation schema - manual type checks needed
});
```

### 5.3 Missing API Type Contracts

- No request/response type DTOs for controllers
- Request types rely on implicit validation in services
- WebSocket message types not centralized
- Event payload types scattered across domain events

---

## 6. Configuration & Environment Type Safety

### 6.1 Environment Variables (Excellent ✓)

**File:** `/var/www/taxi/apps/backend/src/config/env.ts`

**Quality:** ✓ Exemplary

```typescript
const envSchema = z.object({
  DATABASE_URL: z.string().default('postgresql://...'),
  REDIS_URL: z.string().default('redis://...'),
  JWT_SECRET: buildRequiredSecretSchema('JWT_SECRET', 64, '...'),
  // ... 60+ more validations
});

const parsedEnv = envSchema.parse(process.env);
export const env = resolvedEnv;
```

**Strengths:**
- Complete Zod schema
- Type-safe `env` export
- Secret validation
- Default values
- Production checks

**Improvement opportunity:**
- Could separate into logical sections (AUTH, STORAGE, NOTIFICATIONS)
- Could add circular dependency on SENSITIVE_DATA_KEY usage verification

### 6.2 Database Configuration

**Type safety:** Moderate
- Prisma schema provides strong types
- Middleware uses `unknown` in some places
- Tenant isolation middleware has loose types

### 6.3 Configurable Services

**Storage Service:**
- Config-driven S3/Local selection
- S3 client creation is lazy-initialized
- Types for upload/download params are present

**Email Service:**
- Template selection via enum
- Variables passed as `Record<string, unknown>`
- ❌ Should be typed per template

---

## Type Safety Issues Summary

| Category | Count | Severity | Impact |
|----------|-------|----------|--------|
| `Record<string, unknown>` usage | 79 | High | Cannot validate data structure |
| `unknown` in catch blocks | 14 | High | Unsafe error access |
| Missing type narrowing | ~20 | Medium | Runtime errors possible |
| Unvalidated payloads | ~15 | High | Service logic assumes valid input |
| Cast without guards | ~10 | High | No runtime validation |
| Implicit request types | ~30 handlers | Medium | Types from Express extension |
| **TOTAL** | **~170** | - | - |

---

## Top 5 Refactoring Opportunities for Type Safety

### 🔴 **PRIORITY 1: Eliminate `Record<string, unknown>` in Template & Event Systems**

**Current State:** Email, SMS, and notification services use `Record<string, unknown>` for template variables.

**Problem:**
- No compile-time validation of required variables
- Templates could fail at render time if variables missing
- DTOs don't align with actual template needs

**Refactoring Strategy:**
```typescript
// Create typed template variable schemas (NEW)
export const emailTemplateVariables = {
  'password-reset': z.object({
    firstName: z.string(),
    resetLink: z.string().url(),
    expiresIn: z.string(),
  }),
  'invoice-ready': z.object({
    organizationName: z.string(),
    invoiceNumber: z.string(),
    downloadLink: z.string().url(),
  }),
  // ... all templates
} satisfies Record<EmailTemplateId, ZodSchema>;

// Type-safe template renderer
export const renderEmailTemplate = <T extends EmailTemplateId>(
  template: T,
  vars: z.infer<typeof emailTemplateVariables[T]>
): RenderedTemplate => {
  // Implementation
};

// Service update
export type EmailPayload = {
  to: string;
  template: EmailTemplateId;
  vars: ValidatedTemplateVars;  // No unknown!
};
```

**Files to Modify:**
- `services/email.service.ts` - Update EmailPayload type
- `services/notifications.service.ts` - Update NotificationPayload type
- `modules/notifications/templates/email.templates.ts` - Add schema validators
- `modules/notifications/templates/sms.templates.ts` - Add schema validators
- `shared/outbox/domain-events.ts` - Update event payload types
- `jobs/workers/email.worker.ts` - Use validated types
- `jobs/workers/sms.worker.ts` - Use validated types

**Effort:** 6-8 hours | **Impact:** High - Prevents ~30% of identified safety issues

---

### 🔴 **PRIORITY 2: Implement Safe Error Handling with Error Discriminators**

**Current State:** Catch blocks use `error instanceof Error ? error.message : 'Unknown'` pattern.

**Problem:**
- `unknown` errors accessed unsafely
- Error type information lost
- Inconsistent error response format
- 14 vulnerable catch blocks

**Refactoring Strategy:**
```typescript
// Create error discriminator utility (NEW)
export const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'An unexpected error occurred';
};

export const getErrorCode = (error: unknown): string => {
  if (error instanceof DomainError) {
    return error.code;
  }
  if (error instanceof ZodError) {
    return 'VALIDATION_ERROR';
  }
  return 'INTERNAL_ERROR';
};

// Usage pattern
try {
  await risky();
} catch (error) {
  logger.error('Operation failed', {
    message: getErrorMessage(error),
    code: getErrorCode(error),
    type: error instanceof DomainError ? error.constructor.name : typeof error,
  });
  throw error;
}
```

**Files to Modify:**
- Create: `shared/utils/error-utils.ts`
- `services/storage.service.ts` - 3 catch blocks
- `services/geo-config.service.ts` - 1 catch block
- `services/maps.service.ts` - 2 catch blocks
- `services/web-push.service.ts` - 1 catch block
- `websocket/auth.ts` - 1 catch block
- `websocket/handlers/dispatch.handler.ts` - 1 catch block
- `websocket/handlers/location.handler.ts` - 1 catch block
- `jobs/workers/outbox.worker.ts` - 1 catch block
- All remaining catch blocks using this pattern

**Effort:** 4-6 hours | **Impact:** High - Improves error handling safety for 100% of catch blocks

---

### 🟠 **PRIORITY 3: Implement Request/Response Type DTOs for All Controllers**

**Current State:** Controllers accept `request.body` without type validation. Services accept `unknown` payloads.

**Problem:**
- `publishLocation(userId: string, payload: unknown)` - no validation
- WebSocket handlers manually check types
- Request types implicit from Express
- ~15 endpoints with unvalidated payloads

**Refactoring Strategy:**
```typescript
// Create request DTOs with validation (NEW)
// modules/driver-app/driver-app.dtos.ts
export namespace DriverAppDTOs {
  export const PublishLocationRequest = z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    heading: z.number().finite().optional(),
    speedKmh: z.number().finite().optional(),
    accuracyM: z.number().finite().optional(),
    timestamp: z.string().datetime().optional(),
  });
  export type PublishLocationRequest = z.infer<typeof PublishLocationRequest>;

  export const PublishLocationBatchRequest = z.array(PublishLocationRequest).min(1).max(500);
  export type PublishLocationBatchRequest = z.infer<typeof PublishLocationBatchRequest>;

  export const SavePushSubscriptionRequest = z.object({
    endpoint: z.string().url(),
    expirationTime: z.number().int().nullable().optional(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  });
  export type SavePushSubscriptionRequest = z.infer<typeof SavePushSubscriptionRequest>;
}

// Update service signature
async publishLocation(
  userId: string, 
  payload: DriverAppDTOs.PublishLocationRequest
): Promise<LocationPublishResponse> {
  // No need to validate - payload is guaranteed typed
}

// Update controller
async publishLocation(request: Request, response: Response, next: NextFunction) {
  try {
    const payload = DriverAppDTOs.PublishLocationRequest.parse(request.body);
    response.status(201).json({
      data: await driverAppService.publishLocation(request.user!.id, payload),
    });
  } catch (error) {
    next(error);
  }
}
```

**Files to Create/Modify:**
- Create: `modules/*/dtos.ts` for 8+ modules
- Modify all controllers to validate with Zod
- Update service signatures
- WebSocket handlers - add validation before dispatch

**Effort:** 10-12 hours | **Impact:** High - Prevents invalid data from reaching business logic

---

### 🟠 **PRIORITY 4: Add Comprehensive WebSocket Message Type Definitions**

**Current State:** WebSocket handlers use `unknown` payloads with manual type guards.

**Problem:**
- No central contract for socket messages
- 5+ handlers with manual null-check patterns
- Type guards scattered (`typeof payload.lat === 'number'`)
- Cannot autocomplete message structures in client

**Refactoring Strategy:**
```typescript
// Create central WebSocket types (NEW)
// websocket/types.ts
export namespace SocketMessages {
  export const DriverLocationUpdate = z.object({
    driverId: z.string(),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    heading: z.number().finite().optional(),
    speedKmh: z.number().finite().optional(),
    accuracyM: z.number().finite().optional(),
  });
  export type DriverLocationUpdate = z.infer<typeof DriverLocationUpdate>;

  export const DispatchJoin = z.object({
    organizationId: z.string().optional(),
  });
  export type DispatchJoin = z.infer<typeof DispatchJoin>;

  // ... all message types
}

// Type-safe socket event registration
export const registerLocationHandler = (io: Server, socket: Socket) => {
  socket.on(
    'driver:location-update',
    async (payload: unknown, acknowledge?: SocketAckCallback) => {
      const validated = await SocketMessages.DriverLocationUpdate.parseAsync(payload);
      // Now validated has proper types
    }
  );
};
```

**Files to Create/Modify:**
- Create: `websocket/types.ts`
- Modify: All handlers in `websocket/handlers/*.ts`
- Update: `websocket/auth.ts` if needed

**Effort:** 5-7 hours | **Impact:** Medium - Prevents errors in ~5 WebSocket handlers

---

### 🟠 **PRIORITY 5: Eliminate Unsafe Type Casts in Mappers & Middleware**

**Current State:** Many casts like `as Record<string, unknown>` without validation.

**Problem:**
- `organization.settings as Record<string, unknown>` - assumes JSON structure
- `entry.oldData as Record<string, unknown>` - audit data could be null
- `client as unknown as Record<string, ...>` - Prisma client type juggling
- 10+ unsafe casts found

**Refactoring Strategy:**
```typescript
// Replace unsafe casts with type guards (REFACTOR)
// OLD (unsafe)
const toRecord = (value: unknown) => 
  (value && typeof value === 'object' ? (value as Record<string, unknown>) : null);

// NEW (safe)
const toRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }
  // Validate it's not an array or special object
  if (Array.isArray(value) || value instanceof Date || value instanceof Error) {
    return null;
  }
  return value as Record<string, unknown>;
};

// For settings with known structure:
const parseOrganizationSettings = (
  value: unknown
): Partial<OrganizationSettings> | undefined => {
  if (!value) return undefined;
  
  const parsed = OrganizationSettingsSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
};

// Usage
settings: parseOrganizationSettings(organization.settings),
```

**Files to Modify:**
- `repositories/mappers.ts` - 3+ casts
- `modules/organizations/organizations.service.ts` - Settings casting
- `modules/audit/presentation/audit.controller.ts` - Data casting
- `prisma/middleware.ts` - Client casting
- `prisma/tenant-isolation.middleware.ts` - Record casting

**Effort:** 4-5 hours | **Impact:** Medium - Improves type safety in 3 critical modules

---

## Implementation Timeline Recommendation

```
Week 1:  Priority 1 + Priority 2 (Error handling foundation)
         - 12-14 hours total
         - Highest impact, blocks other work

Week 2:  Priority 3 + Priority 4 (Type contracts)
         - 15-19 hours total
         - Validates most APIs & sockets

Week 3:  Priority 5 (Cleanup)
         - 4-5 hours
         - Clean up remaining casts
```

**Total Effort:** ~40 hours | **Type Safety Impact:** Reduces issues by ~85%

---

## Testing Strategy for Type Safety

After implementing these changes:

1. **Unit Tests:** Add tests for each DTO validation
2. **Integration Tests:** Test payload validation at service boundaries
3. **Type Tests:** Use `satisfies` and `as const` to verify types
4. **Linting:** Enable `@typescript-eslint/no-unsafe-*` rules

---

## Monitoring & Prevention

**Post-Implementation:**

1. **ESLint Rules to Enable:**
   ```json
   {
     "@typescript-eslint/no-unsafe-assignment": "error",
     "@typescript-eslint/no-unsafe-argument": "error",
     "@typescript-eslint/no-unsafe-call": "error",
     "@typescript-eslint/explicit-function-return-types": "warn",
     "@typescript-eslint/no-explicit-any": "error",
     "prefer-const": "error"
   }
   ```

2. **Code Review Checklist:**
   - ❌ No `as unknown` casts without validation
   - ❌ No `Record<string, unknown>` in new code
   - ❌ All catch blocks use error utilities
   - ✅ All service functions accept typed parameters

3. **Documentation:**
   - Add type safety guidelines to CONTRIBUTING.md
   - Create example DTOs for new modules
   - Document error handling patterns

---

## Conclusion

The codebase has a **solid foundation** with good error hierarchy and environment validation, but **needs systematic type safety improvements** in:
1. Data transformation layers (mappers, templates)
2. Error handling (catch blocks)
3. Request validation (controllers, WebSocket)
4. Type casting (eliminate unsafe casts)

Implementing the 5 priorities would resolve **~85% of identified issues** and establish patterns for maintainability.
