import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '@/store/authStore';

let socketInstance: Socket | null = null;
const socketBaseUrl = import.meta.env.VITE_SOCKET_URL || undefined;

const getSocketAuth = (token?: string) => {
  const accessToken = token ?? useAuthStore.getState().accessToken ?? '';

  return accessToken
    ? {
        token: accessToken,
      }
    : {};
};

export const getSocket = (token?: string) => {
  const auth = getSocketAuth(token);

  if (!socketInstance) {
    socketInstance = io(socketBaseUrl, {
      autoConnect: false,
      transports: ['websocket'],
      withCredentials: true,
      auth,
    });
  }

  socketInstance.auth = auth;

  return socketInstance;
};

export const disconnectSocket = () => {
  if (!socketInstance) {
    return;
  }

  socketInstance.disconnect();
};

export const createChatSocket = (rideId: string, token: string) =>
  io(socketBaseUrl ? `${socketBaseUrl}/chat` : '/chat', {
    autoConnect: false,
    transports: ['websocket'],
    withCredentials: true,
    auth: {
      rideId,
      token,
    },
  });

export const createTrackingSocket = () =>
  io(socketBaseUrl ? `${socketBaseUrl}/tracking` : '/tracking', {
    autoConnect: false,
    transports: ['websocket'],
    withCredentials: true,
  });
