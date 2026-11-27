import { Prisma } from '@prisma/client';
import { prisma } from '@/config/database';
import type { ChatMessage } from '@/types/models.types';

const chatMessageInclude = Prisma.validator<Prisma.ChatMessageInclude>()({
  sender: {
    select: {
      id: true,
      email: true,
      role: true,
      driver: {
        select: {
          fullName: true,
        },
      },
    },
  },
});

type ChatMessageEntity = Prisma.ChatMessageGetPayload<{ include: typeof chatMessageInclude }>;

const mapChatMessage = (message: ChatMessageEntity): ChatMessage => ({
  id: message.id,
  rideId: message.rideId,
  senderId: message.senderId,
  senderName: message.sender.driver?.fullName ?? message.sender.email,
  senderRole: message.sender.role,
  content: message.content,
  createdAt: message.createdAt.toISOString(),
});

export const chatMessagesRepository = {
  async findByRideId(rideId: string, organizationId: string, limit = 50) {
    const messages = await prisma.chatMessage.findMany({
      where: { rideId, organizationId },
      include: chatMessageInclude,
      orderBy: {
        createdAt: 'desc',
      },
      take: limit,
    });

    return messages.reverse().map(mapChatMessage);
  },

  async create(payload: {
    rideId: string;
    senderId: string;
    content: string;
    organizationId: string;
  }) {
    const message = await prisma.chatMessage.create({
      data: {
        rideId: payload.rideId,
        senderId: payload.senderId,
        content: payload.content,
        organizationId: payload.organizationId,
      },
      include: chatMessageInclude,
    });

    return mapChatMessage(message);
  },
};
