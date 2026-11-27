import type { Server, Socket } from 'socket.io';
import { DISPATCH_ACCESS_ROLES, DRIVER_STATUSES } from '@taxi/shared';
import { hasRequiredRole } from '@/modules/auth/rbac.middleware';
import { dispatchAutoAssignmentService } from '@/modules/dispatch/application/services/auto-assignment.service';
import { driversRepository } from '@/repositories/drivers.repository';
import type { DriverStatus, UserRole } from '@/types/models.types';
import { logger } from '@/utils/logger';
import { getAuthenticatedSocketDriverId, getAuthenticatedSocketUser } from '@/websocket/auth';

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

    socket.join('dispatch-room');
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
        io.to('dispatch-room').emit('driver:status', {
          driverId,
          status,
        });
        acknowledge?.({ ok: true });
      } catch (error) {
        acknowledgeError(
          acknowledge,
          error instanceof Error ? error.message : 'Nu am putut actualiza statusul șoferului.'
        );
      }
    }
  );
};
