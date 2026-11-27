import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { env } from '@/config/env';
import { decrementWebsocketConnections, incrementWebsocketConnections } from '@/monitoring/metrics';
import { authenticateSocketConnection, getAuthenticatedSocketUser } from '@/websocket/auth';
import { driverLocationGateway } from '@/websocket/driver-location.gateway';
import { registerChatNamespace } from '@/websocket/handlers/chat.handler';
import { registerDispatchHandler } from '@/websocket/handlers/dispatch.handler';
import { registerLocationHandler } from '@/websocket/handlers/location.handler';
import { registerNotificationHandler } from '@/websocket/handlers/notification.handler';
import { registerTrackingNamespace } from '@/websocket/handlers/tracking.handler';
import { notificationGateway } from '@/websocket/notification.gateway';
import { rideGateway } from '@/websocket/ride.gateway';

export const createSocketServer = (httpServer: HttpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN.split(',').map((origin: string) => origin.trim()),
      credentials: true,
    },
  });
  driverLocationGateway.register(io);
  notificationGateway.register(io);
  rideGateway.register(io);
  const trackingNamespace = io.of('/tracking');
  driverLocationGateway.registerTracking(trackingNamespace);
  rideGateway.registerTracking(trackingNamespace);

  io.use(authenticateSocketConnection);

  io.on('connection', (socket) => {
    incrementWebsocketConnections('/');
    socket.on('disconnect', () => {
      decrementWebsocketConnections('/');
    });
    socket.join(`user:${getAuthenticatedSocketUser(socket).id}`);
    registerLocationHandler(io, socket);
    registerDispatchHandler(io, socket);
    registerNotificationHandler(io, socket);
  });

  const chatNamespace = registerChatNamespace(io);
  registerTrackingNamespace(trackingNamespace);
  chatNamespace.on('connection', (socket) => {
    incrementWebsocketConnections('/chat');
    socket.on('disconnect', () => {
      decrementWebsocketConnections('/chat');
    });
  });
  trackingNamespace.on('connection', (socket) => {
    incrementWebsocketConnections('/tracking');
    socket.on('disconnect', () => {
      decrementWebsocketConnections('/tracking');
    });
  });
  httpServer.on('close', () => {
    driverLocationGateway.unregister(io);
    driverLocationGateway.unregisterTracking(trackingNamespace);
    notificationGateway.unregister(io);
    rideGateway.unregister(io);
    rideGateway.unregisterTracking(trackingNamespace);
  });

  return io;
};
