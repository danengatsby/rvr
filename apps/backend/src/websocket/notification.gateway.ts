import type { Server } from 'socket.io';
import type { NotificationRecord } from '@/types/models.types';

const socketServers = new Set<Server>();

export const notificationGateway = {
  register(server: Server) {
    socketServers.add(server);
  },

  unregister(server: Server) {
    socketServers.delete(server);
  },

  emitCreated(notification: NotificationRecord) {
    for (const server of socketServers) {
      server.to(`user:${notification.userId}`).emit('notification:new', notification);
    }
  },
};
