import type { NextFunction, Request, Response } from 'express';
import { authService } from '@/modules/auth/auth.service';
import { updateRequestContext } from '@/shared/request-context';

export const authenticate = (request: Request, response: Response, next: NextFunction) => {
  const authorization = request.headers.authorization;

  if (!authorization?.startsWith('Bearer ')) {
    response.status(401).json({ message: 'Missing bearer token' });
    return;
  }

  const token = authorization.replace('Bearer ', '');

  try {
    request.user = authService.verifyAccessToken(token);

    if (
      request.tenant?.organizationId &&
      request.user.role !== 'SUPER_ADMIN' &&
      request.user.organizationId !== request.tenant.organizationId
    ) {
      response.status(403).json({ message: 'Authenticated user does not belong to the requested tenant.' });
      return;
    }

    updateRequestContext({
      userId: request.user.id,
      organizationId: request.user.organizationId ?? request.tenant?.organizationId,
      organizationSlug: request.user.organizationSlug ?? request.tenant?.slug,
      organizationPlan: request.user.organizationPlan ?? request.tenant?.plan,
    });
    next();
  } catch {
    response.status(401).json({ message: 'Invalid or expired token' });
  }
};
