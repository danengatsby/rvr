import { prisma } from '@/config/database';
import { runWithTenantContext } from '@/middleware/tenant.middleware';
import { prismaBaseClient } from '@/prisma/client';
import { driversRepository } from '@/repositories/drivers.repository';
import { ridesRepository } from '@/repositories/rides.repository';
import { notificationsService } from '@/services/notifications.service';
import type { AuthenticatedUser } from '@/types/models.types';

export const CHAT_MESSAGE_NOTIFICATION_TYPE = 'chat.message';

const PREVIEW_MAX_LENGTH = 120;

const toPreview = (content: string) =>
  content.length > PREVIEW_MAX_LENGTH ? `${content.slice(0, PREVIEW_MAX_LENGTH - 1)}…` : content;

type ChatNotificationInput = {
  rideId: string;
  sender: AuthenticatedUser;
  senderName: string;
  content: string;
};

/**
 * Tells the other side of a ride chat that a message arrived, so it is seen even when the chat
 * is not open: the driver gets an in-app + web push notification for dispatcher messages, and
 * dispatchers get one in their notification feed for driver messages.
 */
export const notifyChatRecipients = async ({ rideId, sender, senderName, content }: ChatNotificationInput) => {
  if (!sender.organizationId) {
    return;
  }

  const organization = await prismaBaseClient.organization.findUnique({
    where: { id: sender.organizationId },
    select: { id: true, plan: true, slug: true },
  });

  if (!organization) {
    return;
  }

  // Socket handlers run outside an HTTP request, so set the tenant explicitly; otherwise the
  // operational-user lookup would not be scoped to this organization.
  await runWithTenantContext(
    { organizationId: organization.id, plan: organization.plan, slug: organization.slug },
    async () => {
      const ride = await ridesRepository.findByIdForOrganization(rideId, organization.id);

      if (!ride) {
        return;
      }

      const data = { rideId };
      const body = toPreview(content);

      if (sender.role === 'DRIVER') {
        const notifications = await notificationsService.createForOperationalUsers(
          { type: CHAT_MESSAGE_NOTIFICATION_TYPE, title: `Mesaj de la ${senderName}`, body, data },
          prisma
        );
        await notificationsService.emitCreatedNotifications(notifications);
        return;
      }

      if (!ride.driverId) {
        return;
      }

      const driver = await driversRepository.findById(ride.driverId);

      if (!driver?.userId || driver.userId === sender.id) {
        return;
      }

      const notifications = await notificationsService.createForUser(
        { userId: driver.userId, type: CHAT_MESSAGE_NOTIFICATION_TYPE, title: 'Mesaj de la dispecerat', body, data },
        prisma
      );
      await notificationsService.emitCreatedNotifications(notifications);
    }
  );
};
