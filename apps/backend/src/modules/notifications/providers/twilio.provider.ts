import twilio from 'twilio';
import { env } from '@/config/env';
import type { SmsDeliveryPayload, SmsProvider } from '@/modules/notifications/providers/notification.provider';

export class TwilioProvider implements SmsProvider {
  private readonly client = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);

  constructor() {
    if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_PHONE_NUMBER) {
      throw new Error('Twilio credentials are not fully configured');
    }
  }

  async send(payload: SmsDeliveryPayload) {
    await this.client.messages.create({
      from: env.TWILIO_PHONE_NUMBER!,
      to: payload.to,
      body: payload.body,
    });
  }
}
