import { useEffect, useState } from 'react';
import type { NotificationRecord } from '@taxi/shared';
import { apiService } from '@/services/api';
import { disconnectSocket, getSocket } from '@/services/socket';

type UseDriverRealtimeOptions = {
  accessToken?: string | null;
  onNotification: (notification: NotificationRecord) => void;
};

export const useDriverRealtime = ({
  accessToken,
  onNotification,
}: UseDriverRealtimeOptions) => {
  const [connectionState, setConnectionState] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  const [locationError, setLocationError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) {
      setConnectionState('disconnected');
      disconnectSocket();
      return;
    }

    setLocationError(
      typeof navigator !== 'undefined' && !navigator.geolocation
        ? 'Browserul curent nu suportă localizarea GPS.'
        : null
    );

    const socket = getSocket(accessToken);
    const handleConnect = () => {
      setConnectionState('connected');
      socket.emit('notifications:subscribe');
    };
    const handleDisconnect = () => {
      setConnectionState('disconnected');
    };
    const handleNotification = (notification: NotificationRecord) => {
      onNotification(notification);
    };

    setConnectionState(socket.connected ? 'connected' : 'connecting');
    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('notification:new', handleNotification);

    if (!socket.connected) {
      socket.connect();
    } else {
      handleConnect();
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('notification:new', handleNotification);
    };
  }, [accessToken, onNotification]);

  return {
    connectionState,
    locationError,
    updateAvailability: (status: 'DISPONIBIL' | 'OFFLINE') => apiService.setAvailability(status),
  };
};
