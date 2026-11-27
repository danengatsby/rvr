export type SmsTemplateId = 'generic-message' | 'ride-confirmation' | 'tracking-link' | 'otp';

const asString = (value: unknown, fallback = '') => (typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback);

export const renderSmsTemplate = (template: SmsTemplateId, vars: Record<string, unknown> = {}) => {
  switch (template) {
    case 'ride-confirmation':
      return `Cursa ta a fost confirmată. Cod: ${asString(vars.rideId, '—')}.`;
    case 'tracking-link':
      return `Urmărește șoferul aici: ${asString(vars.url, 'link indisponibil')}`;
    case 'otp':
      return `Codul tău Taxi este ${asString(vars.code, '000000')}.`;
    case 'generic-message':
    default:
      return asString(vars.message, 'Ai primit o notificare din platforma Taxi.');
  }
};
