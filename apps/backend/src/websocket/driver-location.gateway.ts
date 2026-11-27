import type { Namespace, Server } from 'socket.io';

const socketServers = new Set<Server>();
const publicNamespaces = new Set<Namespace>();

export const driverLocationGateway = {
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

  emitUpdated(payload: { driverId: string; rideId?: string; lat: number; lng: number; heading?: number }) {
    for (const server of socketServers) {
      server.to('dispatch-room').emit('driver:location', payload);
    }

    if (!payload.rideId) {
      return;
    }

    for (const namespace of publicNamespaces) {
      namespace.to(`public:ride:${payload.rideId}`).emit('driver:location', payload);
    }
  },
};
