import { io } from 'socket.io-client';

const socketBaseUrl = import.meta.env.VITE_SOCKET_URL || undefined;

export const createTrackingSocket = () =>
  io(socketBaseUrl ? `${socketBaseUrl}/tracking` : '/tracking', {
    autoConnect: false,
    transports: ['websocket'],
    withCredentials: true,
  });
