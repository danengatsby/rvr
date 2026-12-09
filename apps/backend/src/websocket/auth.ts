import type { Socket } from 'socket.io';
import type { AuthenticatedUser } from '@/types/models.types';
import { authService } from '@/modules/auth/auth.service';
import { runWithTenantContext, type TenantContext } from '@/middleware/tenant.middleware';
import { driversRepository } from '@/repositories/drivers.repository';

export type AuthenticatedSocketData = {
  user: AuthenticatedUser;
  driverId?: string;
};

const getTokenFromAuthorizationHeader = (authorizationHeader: unknown) => {
  if (typeof authorizationHeader !== 'string' || !authorizationHeader.startsWith('Bearer ')) {
    return '';
  }

  return authorizationHeader.slice('Bearer '.length).trim();
};

export const extractSocketAccessToken = (socket: Pick<Socket, 'handshake'>) => {
  const authToken =
    typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token.trim() : '';

  if (authToken) {
    return authToken;
  }

  return getTokenFromAuthorizationHeader(socket.handshake.headers.authorization);
};

export const resolveSocketIdentity = async (
  socket: Pick<Socket, 'handshake'>
): Promise<AuthenticatedSocketData> => {
  const token = extractSocketAccessToken(socket);

  if (!token) {
    throw new Error('Missing access token for socket connection.');
  }

  const user = authService.verifyAccessToken(token);

  if (user.role !== 'DRIVER') {
    return { user };
  }

  const driver = await runWithAuthenticatedSocketTenant(user, () => driversRepository.findByUserId(user.id));

  if (!driver) {
    throw new Error('Authenticated driver has no driver profile.');
  }

  return {
    user,
    driverId: driver.id,
  };
};

export const authenticateSocketConnection = async (
  socket: Socket,
  next: (error?: Error) => void
) => {
  try {
    socket.data = {
      ...(socket.data ?? {}),
      ...(await resolveSocketIdentity(socket)),
    };
    next();
  } catch (error) {
    next(error instanceof Error ? error : new Error('Socket authentication failed.'));
  }
};

export const getAuthenticatedSocketData = (socket: Pick<Socket, 'data'>): AuthenticatedSocketData => {
  const user = (socket.data as Partial<AuthenticatedSocketData>)?.user;

  if (!user) {
    throw new Error('Socket connection is not authenticated.');
  }

  return socket.data as AuthenticatedSocketData;
};

export const getAuthenticatedSocketUser = (socket: Pick<Socket, 'data'>) =>
  getAuthenticatedSocketData(socket).user;

export const getAuthenticatedSocketDriverId = (socket: Pick<Socket, 'data'>) => {
  const driverId = getAuthenticatedSocketData(socket).driverId;

  if (!driverId) {
    throw new Error('Socket connection is not bound to a driver identity.');
  }

  return driverId;
};

export const runWithAuthenticatedSocketTenant = <T>(
  user: AuthenticatedUser,
  callback: () => T,
  tenantOverride?: TenantContext
) => {
  const tenant = tenantOverride ?? (user.organizationId
    ? {
        organizationId: user.organizationId,
        plan: user.organizationPlan ?? 'PRO',
        slug: user.organizationSlug ?? 'default',
      }
    : undefined);

  if (!tenant) {
    throw new Error('Authenticated socket user has no organization context.');
  }

  return runWithTenantContext(tenant, callback);
};
