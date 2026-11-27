import type { TenantContext } from '@/middleware/tenant.middleware';
import type { AuthenticatedUser } from '@/types/models.types';
import type { ClientAccessTokenPayload } from '@/modules/client/client-auth.service';

declare global {
  namespace Express {
    interface Request {
      tenant?: TenantContext;
      user?: AuthenticatedUser;
      clientAuth?: ClientAccessTokenPayload;
    }
  }
}

export {};
