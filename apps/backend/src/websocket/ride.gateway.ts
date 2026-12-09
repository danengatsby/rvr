import type { Namespace, Server } from 'socket.io';
import type { RideRecord } from '@/types/models.types';
import { getTenantContext } from '@/middleware/tenant.middleware';
import { GLOBAL_DISPATCH_ROOM, getOrganizationDispatchRoom } from '@/websocket/dispatch-rooms';

const socketServers = new Set<Server>();
const publicNamespaces = new Set<Namespace>();

const emitToDispatchers = (server: Server, event: string, payload: unknown) => {
  const organizationId = getTenantContext()?.organizationId;
  if (organizationId) {
    server.to(getOrganizationDispatchRoom(organizationId)).emit(event, payload);
  }
  server.to(GLOBAL_DISPATCH_ROOM).emit(event, payload);
};

export const rideGateway = {
  register(server: Server) {
    socketServers.add(server);
  },

  registerTracking(namespace: Namespace) {
    publicNamespaces.add(namespace);
  },

  unregister(server: Server) {
    socketServers.delete(server);
  },

  unregisterTracking(namespace: Namespace) {
    publicNamespaces.delete(namespace);
  },

  emitUpdated(ride: RideRecord) {
    for (const server of socketServers) {
      emitToDispatchers(server, 'ride:updated', ride);
    }

    for (const namespace of publicNamespaces) {
      namespace.to(`public:ride:${ride.id}`).emit('ride:updated', ride);
    }
  },

  emitReassigned(payload: { rideId: string; previousDriverId: string; newDriverId: string; reason: string }) {
    for (const server of socketServers) {
      emitToDispatchers(server, 'ride:reassigned', payload);
    }

    for (const namespace of publicNamespaces) {
      namespace.to(`public:ride:${payload.rideId}`).emit('ride:reassigned', payload);
    }
  },

  emitCancelled(payload: { rideId: string; reason: string }) {
    for (const server of socketServers) {
      emitToDispatchers(server, 'ride:cancelled', payload);
    }

    for (const namespace of publicNamespaces) {
      namespace.to(`public:ride:${payload.rideId}`).emit('ride:cancelled', payload);
    }
  },
};
