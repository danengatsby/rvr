import type { NextFunction, Request, Response } from 'express';
import { clientAuthService } from '@/modules/client/client-auth.service';
import { updateRequestContext } from '@/shared/request-context';

export const authenticateClient = (request: Request, response: Response, next: NextFunction) => {
  const authorization = request.headers.authorization;

  if (!authorization?.startsWith('Bearer ')) {
    response.status(401).json({ message: 'Missing client bearer token' });
    return;
  }

  try {
    request.clientAuth = clientAuthService.verifyAccessToken(authorization.replace('Bearer ', ''));
    updateRequestContext({ clientId: request.clientAuth.id });
    next();
  } catch {
    response.status(401).json({ message: 'Invalid or expired client token' });
  }
};
