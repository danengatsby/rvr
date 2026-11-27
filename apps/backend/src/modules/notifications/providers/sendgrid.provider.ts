import sgMail from '@sendgrid/mail';
import { env } from '@/config/env';
import type { EmailDeliveryPayload, EmailProvider } from '@/modules/notifications/providers/notification.provider';

export class SendGridProvider implements EmailProvider {
  constructor(apiKey = env.SENDGRID_API_KEY) {
    if (!apiKey) {
      throw new Error('SENDGRID_API_KEY is not configured');
    }

    if (!env.SENDGRID_FROM_EMAIL) {
      throw new Error('SENDGRID_FROM_EMAIL is not configured');
    }

    sgMail.setApiKey(apiKey);
  }

  async send(payload: EmailDeliveryPayload) {
    await sgMail.send({
      to: payload.to,
      from: {
        email: env.SENDGRID_FROM_EMAIL!,
        name: env.SENDGRID_FROM_NAME ?? 'Taxi Platform',
      },
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    });
  }
}
