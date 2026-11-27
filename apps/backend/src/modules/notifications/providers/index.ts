import type { EmailProvider, SmsProvider } from '@/modules/notifications/providers/notification.provider';
import { LoggerEmailProvider, LoggerSmsProvider } from '@/modules/notifications/providers/logger.provider';
import { SendGridProvider } from '@/modules/notifications/providers/sendgrid.provider';
import { TwilioProvider } from '@/modules/notifications/providers/twilio.provider';
import { env } from '@/config/env';

let emailProvider: EmailProvider | null = null;
let smsProvider: SmsProvider | null = null;

const hasSendGridConfig = () => Boolean(env.SENDGRID_API_KEY && env.SENDGRID_FROM_EMAIL);
const hasTwilioConfig = () => Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_PHONE_NUMBER);

export const resolveEmailProviderName = () => (hasSendGridConfig() ? 'sendgrid' : 'logger');
export const resolveSmsProviderName = () => (hasTwilioConfig() ? 'twilio' : 'logger');

export const getEmailProvider = () => {
  if (!emailProvider) {
    emailProvider = hasSendGridConfig() ? new SendGridProvider() : new LoggerEmailProvider();
  }

  return emailProvider;
};

export const getSmsProvider = () => {
  if (!smsProvider) {
    smsProvider = hasTwilioConfig() ? new TwilioProvider() : new LoggerSmsProvider();
  }

  return smsProvider;
};
