export type EmailTemplateId =
  | 'driver-welcome'
  | 'driver-pending-review'
  | 'driver-approved'
  | 'driver-rejected'
  | 'payment-receipt'
  | 'operational-message';

type RenderedEmailTemplate = {
  subject: string;
  html: string;
  text: string;
};

const asString = (value: unknown, fallback = '') => (typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback);

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const renderLayout = ({
  title,
  intro,
  lines,
  ctaLabel,
  ctaUrl,
}: {
  title: string;
  intro: string;
  lines: string[];
  ctaLabel?: string;
  ctaUrl?: string;
}): RenderedEmailTemplate => {
  const escapedTitle = escapeHtml(title);
  const escapedIntro = escapeHtml(intro);
  const escapedLines = lines.filter(Boolean).map((line) => escapeHtml(line));
  const escapedCtaLabel = ctaLabel ? escapeHtml(ctaLabel) : undefined;
  const escapedCtaUrl = ctaUrl ? escapeHtml(ctaUrl) : undefined;

  return {
    subject: title,
    html: [
      '<!doctype html>',
      '<html lang="ro"><body style="margin:0;background:#f4f7fb;font-family:Arial,sans-serif;color:#102033;">',
      '<div style="max-width:640px;margin:0 auto;padding:32px 20px;">',
      '<div style="background:#ffffff;border-radius:20px;padding:32px;border:1px solid rgba(16,32,51,0.08);">',
      `<h1 style="margin:0 0 16px;font-size:28px;line-height:1.1;">${escapedTitle}</h1>`,
      `<p style="margin:0 0 18px;font-size:16px;line-height:1.6;color:#334155;">${escapedIntro}</p>`,
      ...escapedLines.map(
        (line) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#475569;">${line}</p>`
      ),
      escapedCtaLabel && escapedCtaUrl
        ? `<p style="margin:24px 0 0;"><a href="${escapedCtaUrl}" style="display:inline-block;padding:12px 18px;border-radius:12px;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:700;">${escapedCtaLabel}</a></p>`
        : '',
      '</div></div></body></html>',
    ].join(''),
    text: [title, intro, ...lines.filter(Boolean), ctaLabel && ctaUrl ? `${ctaLabel}: ${ctaUrl}` : ''].filter(Boolean).join('\n'),
  };
};

export const renderEmailTemplate = (
  template: EmailTemplateId,
  vars: Record<string, unknown> = {}
): RenderedEmailTemplate => {
  switch (template) {
    case 'driver-welcome': {
      const firstName = asString(vars.firstName, 'Șofer');
      const loginUrl = asString(vars.loginUrl);
      const tempPassword = asString(vars.tempPassword);

      return renderLayout({
        title: 'Bine ai venit în platforma Taxi',
        intro: `Salut, ${firstName}. Contul tău de șofer a fost creat și poți continua conectarea în platformă.`,
        lines: [
          tempPassword ? `Parola temporară: ${tempPassword}` : '',
          loginUrl ? `Link de conectare: ${loginUrl}` : '',
        ],
        ctaLabel: loginUrl ? 'Deschide platforma' : undefined,
        ctaUrl: loginUrl || undefined,
      });
    }
    case 'driver-pending-review': {
      const driverName = asString(vars.driverName, 'un șofer nou');
      const reviewUrl = asString(vars.reviewUrl);

      return renderLayout({
        title: 'Dosar șofer în așteptare',
        intro: `Dosarul pentru ${driverName} este gata pentru revizie administrativă.`,
        lines: ['Verifică documentele și aprobă sau respinge dosarul direct din panoul de șoferi.'],
        ctaLabel: reviewUrl ? 'Deschide revizia' : undefined,
        ctaUrl: reviewUrl || undefined,
      });
    }
    case 'driver-approved': {
      const firstName = asString(vars.firstName, 'Șofer');
      const loginUrl = asString(vars.loginUrl);

      return renderLayout({
        title: 'Contul de șofer a fost aprobat',
        intro: `Salut, ${firstName}. Dosarul tău a fost aprobat și contul este acum activ.`,
        lines: ['Poți intra în aplicația de șofer și începe activitatea operațională.'],
        ctaLabel: loginUrl ? 'Intră în aplicație' : undefined,
        ctaUrl: loginUrl || undefined,
      });
    }
    case 'driver-rejected': {
      const firstName = asString(vars.firstName, 'Șofer');
      const reason = asString(vars.reason, 'Lipsesc informații suplimentare pentru aprobare.');

      return renderLayout({
        title: 'Dosarul de șofer a fost respins',
        intro: `Salut, ${firstName}. Dosarul tău nu a putut fi aprobat în forma actuală.`,
        lines: [`Motivul respingerii: ${reason}`],
      });
    }
    case 'payment-receipt': {
      const firstName = asString(vars.firstName, 'Client');
      const amount = asString(vars.amount, '0.00');
      const currency = asString(vars.currency, 'RON');
      const rideId = asString(vars.rideId, 'necunoscut');
      const receiptUrl = asString(vars.receiptUrl);
      const date = asString(vars.date);

      return renderLayout({
        title: 'Chitanță plată cursă',
        intro: `Salut, ${firstName}. Plata pentru cursa ${rideId} a fost confirmată.`,
        lines: [
          `Suma: ${amount} ${currency}`,
          date ? `Data: ${date}` : '',
        ],
        ctaLabel: receiptUrl ? 'Descarcă chitanța' : undefined,
        ctaUrl: receiptUrl || undefined,
      });
    }
    case 'operational-message':
    default: {
      const subject = asString(vars.subject, 'Notificare operațională Taxi');
      const body = asString(vars.body, 'Ai primit o notificare operațională din platformă.');

      return renderLayout({
        title: subject,
        intro: body,
        lines: [],
      });
    }
  }
};
