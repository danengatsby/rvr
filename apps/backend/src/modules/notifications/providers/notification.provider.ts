export type EmailDeliveryPayload = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type SmsDeliveryPayload = {
  to: string;
  body: string;
};

export interface EmailProvider {
  send(payload: EmailDeliveryPayload): Promise<void>;
}

export interface SmsProvider {
  send(payload: SmsDeliveryPayload): Promise<void>;
}
