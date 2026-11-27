import { useEffect } from 'react';
import { getSocket } from '@/services/socket';
import { useAuthStore } from '@/store/authStore';

export const useWebSocket = <T>(eventName: string, handler: (payload: T) => void) => {
  const accessToken = useAuthStore((state) => state.accessToken);

  useEffect(() => {
    if (!accessToken) {
      return;
    }

    const socket = getSocket(accessToken);

    if (!socket.connected) {
      socket.connect();
    }

    socket.on(eventName, handler);

    return () => {
      socket.off(eventName, handler);
    };
  }, [accessToken, eventName, handler]);
};
