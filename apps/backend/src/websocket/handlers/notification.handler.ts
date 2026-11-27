import type { Server, Socket } from 'socket.io';
import { getAuthenticatedSocketUser } from '@/websocket/auth';

type SocketAck = {
  ok: boolean;
};

export const registerNotificationHandler = (_io: Server, socket: Socket) => {
  socket.on('notifications:subscribe', (payloadOrAcknowledge?: unknown, acknowledge?: (response: SocketAck) => void) => {
    const nextAcknowledge =
      typeof payloadOrAcknowledge === 'function'
        ? (payloadOrAcknowledge as (response: SocketAck) => void)
        : acknowledge;
    socket.join(`user:${getAuthenticatedSocketUser(socket).id}`);
    nextAcknowledge?.({ ok: true });
  });
};
