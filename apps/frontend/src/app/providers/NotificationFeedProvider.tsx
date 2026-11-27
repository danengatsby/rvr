import type { PropsWithChildren } from 'react';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { disconnectSocket, getSocket } from '@/services/socket';
import { useAuthStore } from '@/store/authStore';
import type { AppNotification } from '@/types/notification.types';

const sortNotifications = (notifications: AppNotification[]) =>
  [...notifications].sort(
    (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
  );

export const NotificationFeedProvider = ({ children }: PropsWithChildren) => {
  const queryClient = useQueryClient();
  const status = useAuthStore((state) => state.status);
  const accessToken = useAuthStore((state) => state.accessToken);

  useEffect(() => {
    if (status !== 'authenticated' || !accessToken) {
      queryClient.removeQueries({ queryKey: ['notifications'] });
      disconnectSocket();
      return;
    }

    const socket = getSocket(accessToken);
    const subscribe = () => {
      socket.emit('notifications:subscribe');
    };
    const handleCreatedNotification = (notification: AppNotification) => {
      queryClient.setQueryData<AppNotification[]>(['notifications'], (currentNotifications) =>
        sortNotifications([
          notification,
          ...(currentNotifications ?? []).filter((currentNotification) => currentNotification.id !== notification.id),
        ])
      );
    };

    socket.on('connect', subscribe);
    socket.on('notification:new', handleCreatedNotification);

    if (!socket.connected) {
      socket.connect();
    } else {
      subscribe();
    }

    return () => {
      socket.off('connect', subscribe);
      socket.off('notification:new', handleCreatedNotification);
    };
  }, [accessToken, queryClient, status]);

  return children;
};
