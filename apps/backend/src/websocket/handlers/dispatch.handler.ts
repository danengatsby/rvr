import type { Server, Socket } from 'socket.io';
import { DISPATCH_ACCESS_ROLES, DRIVER_STATUSES } from '@taxi/shared';
import { hasRequiredRole } from '@/modules/auth/rbac.middleware';
import { dispatchAutoAssignmentService } from '@/modules/dispatch/application/services/auto-assignment.service';
import { getTenantContext } from '@/middleware/tenant.middleware';
import { prismaBaseClient } from '@/prisma/client';
import { driversRepository } from '@/repositories/drivers.repository';
import type { DriverStatus, UserRole } from '@/types/models.types';
import { logger } from '@/utils/logger';
import { getAuthenticatedSocketDriverId, getAuthenticatedSocketUser, runWithAuthenticatedSocketTenant } from '@/websocket/auth';
import { GLOBAL_DISPATCH_ROOM, getOrganizationDispatchRoom } from '@/websocket/dispatch-rooms';

type SocketAck = {
  ok: boolean;
  error?: string;
};

type SocketAckCallback = (response: SocketAck) => void;

const selfManagedDriverStatuses = new Set<DriverStatus>(['DISPONIBIL', 'OFFLINE']);
const validDriverStatuses = new Set<DriverStatus>(DRIVER_STATUSES);
const isDispatchRole = (role: UserRole) => hasRequiredRole(role, DISPATCH_ACCESS_ROLES);

const acknowledgeError = (acknowledge: SocketAckCallback | undefined, error: string) => {
  acknowledge?.({
    ok: false,
    error,
  });
};

export const registerDispatchHandler = (io: Server, socket: Socket) => {
  socket.on('dispatch:join', (payloadOrAcknowledge?: unknown, acknowledge?: SocketAckCallback) => {
    const user = getAuthenticatedSocketUser(socket);
    const nextAcknowledge =
      typeof payloadOrAcknowledge === 'function'
        ? (payloadOrAcknowledge as SocketAckCallback)
        : acknowledge;

    if (!isDispatchRole(user.role)) {
      acknowledgeError(nextAcknowledge, 'Nu ai permisiunea să accesezi camera de dispecerat.');
      return;
    }

    if (user.role === 'SUPER_ADMIN') {
      socket.join(GLOBAL_DISPATCH_ROOM);
    } else if (user.organizationId) {
      socket.join(getOrganizationDispatchRoom(user.organizationId));
    } else {
      acknowledgeError(nextAcknowledge, 'Utilizatorul nu are o organizație asociată.');
      return;
    }
    nextAcknowledge?.({ ok: true });
  });

  socket.on(
    'driver:status-change',
    async (
      payload: { driverId?: string; status?: string },
      acknowledge?: SocketAckCallback
    ) => {
      const user = getAuthenticatedSocketUser(socket);
      const driverId = typeof payload?.driverId === 'string' ? payload.driverId.trim() : '';
      const status = typeof payload?.status === 'string' ? payload.status : '';

      if (!driverId || !validDriverStatuses.has(status as DriverStatus)) {
        acknowledgeError(acknowledge, 'Statusul șoferului este invalid.');
        return;
      }

      if (user.role === 'DRIVER') {
        if (driverId !== getAuthenticatedSocketDriverId(socket)) {
          acknowledgeError(acknowledge, 'Nu poți modifica statusul altui șofer.');
          return;
        }

        if (!selfManagedDriverStatuses.has(status as DriverStatus)) {
          acknowledgeError(acknowledge, 'Șoferul poate seta doar statusurile DISPONIBIL sau OFFLINE.');
          return;
        }
      } else if (!isDispatchRole(user.role)) {
        acknowledgeError(acknowledge, 'Nu ai permisiunea să modifici statusul șoferilor.');
        return;
      }

      try {
        const updateDriverStatus = async () => {
          const driver = await driversRepository.findById(driverId);

          if (!driver) {
            acknowledgeError(acknowledge, 'Șoferul nu a fost găsit.');
            return;
          }

          await driversRepository.setAvailability(driverId, status as DriverStatus);
          if (status === 'DISPONIBIL') {
            try {
              await dispatchAutoAssignmentService.assignOldestPendingRide();
            } catch (error) {
              logger.error('Auto-assignment failed after dispatch status change', {
                driverId,
                error,
              });
            }
          }

          const tenantId = getTenantContext()?.organizationId ?? user.organizationId;
          if (!tenantId) {
            throw new Error('Șoferul nu are o organizație asociată.');
          }

          io.to(getOrganizationDispatchRoom(tenantId)).emit('driver:status', {
            driverId,
            status,
          });
          io.to(GLOBAL_DISPATCH_ROOM).emit('driver:status', { driverId, status });
          acknowledge?.({ ok: true });
        };

        if (user.role === 'SUPER_ADMIN') {
          const targetDriver = await prismaBaseClient.driver.findUnique({
            where: { id: driverId },
            select: {
              organizationId: true,
              organization: { select: { id: true, plan: true, slug: true } },
            },
          });

          if (!targetDriver?.organization) {
            acknowledgeError(acknowledge, 'Șoferul nu a fost găsit.');
            return;
          }

          await runWithAuthenticatedSocketTenant(
            user,
            updateDriverStatus,
            {
              organizationId: targetDriver.organization.id,
              plan: targetDriver.organization.plan,
              slug: targetDriver.organization.slug,
            }
          );
        } else {
          await runWithAuthenticatedSocketTenant(user, updateDriverStatus);
        }
      } catch (error) {
        acknowledgeError(
          acknowledge,
          error instanceof Error ? error.message : 'Nu am putut actualiza statusul șoferului.'
        );
      }
    }
  );
};
