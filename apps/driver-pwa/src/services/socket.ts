import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '@/store/authStore';

type SocketAck = {
  ok: boolean;
  error?: string;
};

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

export const emitSocketAck = <TPayload>(event: string, payload: TPayload) =>
  new Promise<void>((resolve, reject) => {
    const socket = getSocket();

    socket.emit(event, payload, (response: SocketAck) => {
      if (response?.ok) {
        resolve();
        return;
      }

      reject(new Error(response?.error ?? 'Operațiunea realtime a eșuat.'));
    });
  });

/** Ride chat with dispatch; the server checks the ride is assigned to this driver. */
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
