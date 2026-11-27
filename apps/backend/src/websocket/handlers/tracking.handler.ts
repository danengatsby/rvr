import type { Namespace, Socket } from 'socket.io';
import { trackingService } from '@/modules/tracking/tracking.service';

type SocketAck = {
  ok: boolean;
  error?: string;
};

type SocketAckCallback = (response: SocketAck) => void;

export const registerTrackingNamespace = (namespace: Namespace) => {
  namespace.on('connection', (socket: Socket) => {
    socket.on(
      'join:tracking',
      async (payload: { token?: string } | undefined, acknowledge?: SocketAckCallback) => {
        const token = typeof payload?.token === 'string' ? payload.token.trim() : '';

        if (!token) {
          acknowledge?.({
            ok: false,
            error: 'Tokenul public de tracking lipsește.',
          });
          socket.emit('tracking:invalid');
          return;
        }

        const trackingState = await trackingService.getPublicTrackingState(token);

        if (!trackingState) {
          acknowledge?.({
            ok: false,
            error: 'Linkul public de tracking este invalid sau a expirat.',
          });
          socket.emit('tracking:invalid');
          return;
        }

        socket.join(`public:ride:${trackingState.ride.id}`);
        socket.emit('tracking:state', trackingState);
        acknowledge?.({ ok: true });
      }
    );
  });
};
