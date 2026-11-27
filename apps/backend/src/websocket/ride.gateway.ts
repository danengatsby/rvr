import type { Namespace, Server } from 'socket.io';
import type { RideRecord } from '@/types/models.types';

const socketServers = new Set<Server>();
const publicNamespaces = new Set<Namespace>();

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
      server.to('dispatch-room').emit('ride:updated', ride);
    }

    for (const namespace of publicNamespaces) {
      namespace.to(`public:ride:${ride.id}`).emit('ride:updated', ride);
    }
  },

  emitReassigned(payload: { rideId: string; previousDriverId: string; newDriverId: string; reason: string }) {
    for (const server of socketServers) {
      server.to('dispatch-room').emit('ride:reassigned', payload);
    }

    for (const namespace of publicNamespaces) {
      namespace.to(`public:ride:${payload.rideId}`).emit('ride:reassigned', payload);
    }
  },

  emitCancelled(payload: { rideId: string; reason: string }) {
    for (const server of socketServers) {
      server.to('dispatch-room').emit('ride:cancelled', payload);
    }

    for (const namespace of publicNamespaces) {
      namespace.to(`public:ride:${payload.rideId}`).emit('ride:cancelled', payload);
    }
  },
};
