import { DISPATCH_ACCESS_ROLES } from '@taxi/shared';
import { hasRequiredRole } from '@/modules/auth/rbac.middleware';
import type { Server, Socket } from 'socket.io';
import { chatMessagesRepository } from '@/repositories/chat-messages.repository';
import { ridesRepository } from '@/repositories/rides.repository';
import type { AuthenticatedUser } from '@/types/models.types';
import { logger } from '@/utils/logger';
import { notifyChatRecipients } from '@/websocket/handlers/chat-notifications';
import { resolveSocketIdentity, type AuthenticatedSocketData } from '@/websocket/auth';

type ChatSocketData = {
  rideId: string;
  roomName: string;
  user: AuthenticatedUser;
  driverId?: string;
};

type ChatSendPayload = {
  content: string;
};

type ChatAck = {
  ok: boolean;
  error?: string;
};

const getRoomName = (rideId: string) => `ride:${rideId}`;

const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

const assertUserCanJoinRideChat = async (user: AuthenticatedUser, rideId: string, driverId?: string) => {
  if (!user.organizationId) {
    throw new Error('Authenticated user has no organization.');
  }

  const ride = await ridesRepository.findByIdForOrganization(rideId, user.organizationId);

  if (!ride) {
    throw new Error('Ride chat is available only for existing rides.');
  }

  if (hasRequiredRole(user.role, DISPATCH_ACCESS_ROLES)) {
    return;
  }

  if (user.role === 'DRIVER' && driverId === ride.driverId) {
    return;
  }

  throw new Error('You are not allowed to access this ride chat.');
};

export const registerChatNamespace = (io: Server) => {
  const chatNamespace = io.of('/chat');

  chatNamespace.use(async (socket, next) => {
    try {
      const token =
        typeof socket.handshake.auth.token === 'string' ? socket.handshake.auth.token.trim() : '';
      const rideId =
        typeof socket.handshake.auth.rideId === 'string' ? socket.handshake.auth.rideId.trim() : '';

      if (!token) {
        throw new Error('Missing access token for chat connection.');
      }

      if (!rideId || !isUuid(rideId)) {
        throw new Error('Invalid ride id for chat connection.');
      }

      const identity = await resolveSocketIdentity(socket);
      await assertUserCanJoinRideChat(identity.user, rideId, identity.driverId);

      socket.data = {
        ...(socket.data ?? {}),
        rideId,
        roomName: getRoomName(rideId),
        ...identity,
      } as ChatSocketData & AuthenticatedSocketData;

      next();
    } catch (error) {
      next(error instanceof Error ? error : new Error('Chat authentication failed.'));
    }
  });

  chatNamespace.on('connection', async (socket: Socket<any, any, any, ChatSocketData>) => {
    const { rideId, roomName, user } = socket.data;
    socket.join(roomName);

    try {
      socket.emit(
        'chat:history',
        await chatMessagesRepository.findByRideId(rideId, user.organizationId!)
      );
    } catch (error) {
      logger.error('Failed to load chat history', {
        rideId,
        userId: user.id,
        error,
      });
      socket.emit('chat:error', {
        message: 'Nu am putut încărca istoricul conversației.',
      });
    }

    socket.on('chat:send', async (payload: ChatSendPayload, acknowledge?: (response: ChatAck) => void) => {
      const content = typeof payload?.content === 'string' ? payload.content.trim() : '';

      if (!content) {
        acknowledge?.({
          ok: false,
          error: 'Mesajul nu poate fi gol.',
        });
        return;
      }

      if (content.length > 500) {
        acknowledge?.({
          ok: false,
          error: 'Mesajul nu poate depăși 500 de caractere.',
        });
        return;
      }

      try {
        const message = await chatMessagesRepository.create({
          rideId,
          senderId: user.id,
          content,
          organizationId: user.organizationId!,
        });

        chatNamespace.to(roomName).emit('chat:message', message);
        acknowledge?.({ ok: true });

        void notifyChatRecipients({
          rideId,
          sender: user,
          senderName: message.senderName,
          content,
        }).catch((error) => {
          logger.warn('Failed to notify chat recipients', { rideId, userId: user.id, error });
        });
      } catch (error) {
        logger.error('Failed to persist chat message', {
          rideId,
          userId: user.id,
          error,
        });
        acknowledge?.({
          ok: false,
          error: 'Nu am putut trimite mesajul.',
        });
      }
    });
  });

  return chatNamespace;
};
