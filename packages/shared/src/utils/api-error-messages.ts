/**
 * Romanian text for API errors whose backend message is English or too technical for end users.
 * The API keeps its messages stable for logs and integrations; the apps translate by `code`.
 * Codes whose backend message is already Romanian are intentionally not listed.
 */
const API_ERROR_MESSAGES_RO: Readonly<Record<string, string>> = {
  INVALID_CREDENTIALS: 'Email sau parolă incorectă.',
  USER_INACTIVE: 'Contul este dezactivat. Contactează administratorul organizației.',
  DEMO_LOGIN_DISABLED: 'Contul demo nu este disponibil pe această platformă.',
  DEMO_USER_NOT_FOUND: 'Contul demo nu este configurat.',
  REFRESH_TOKEN_MISSING: 'Sesiunea a expirat. Autentifică-te din nou.',
  REFRESH_TOKEN_INVALID: 'Sesiunea a expirat. Autentifică-te din nou.',
  ORGANIZATION_NOT_FOUND: 'Organizația nu există sau este inactivă. Verifică identificatorul organizației.',
  MAPS_PROVIDER_UNAVAILABLE: 'Serviciul de hărți nu este disponibil momentan. Încearcă din nou în câteva minute.',
  ADDRESS_NOT_FOUND: 'Adresa nu a fost găsită. Verifică strada, numărul și localitatea.',
  ROUTE_NOT_FOUND: 'Nu am putut calcula traseul dintre cele două adrese.',
  TARIFF_ZONE_NOT_CONFIGURED: 'Nu există niciun tarif activ configurat pentru organizație.',
  RIDE_NOT_FOUND: 'Cursa nu există sau nu mai este disponibilă.',
  DRIVER_UNAVAILABLE: 'Șoferul nu mai este disponibil. Alege alt șofer.',
  INVALID_RIDE_STATE: 'Statusul cursei s-a schimbat între timp. Reîmprospătează pagina și încearcă din nou.',
  SERVICE_UNAVAILABLE: 'Serviciul nu este disponibil momentan. Încearcă din nou în câteva minute.',
};

const VALIDATION_FAILED_MESSAGE = 'Payload validation failed';
const INTERNAL_ERROR_MESSAGE = 'Internal server error';

export const NETWORK_ERROR_MESSAGE_RO = 'Nu ne putem conecta la server. Verifică conexiunea la internet și încearcă din nou.';

export type ApiErrorPayload = {
  code?: unknown;
  message?: unknown;
  issues?: {
    formErrors?: unknown;
    fieldErrors?: unknown;
  };
};

const firstString = (values: unknown): string | undefined =>
  Array.isArray(values) ? values.find((value): value is string => typeof value === 'string' && value.length > 0) : undefined;

const firstValidationIssue = (issues: ApiErrorPayload['issues']) => {
  const fieldErrors =
    issues?.fieldErrors && typeof issues.fieldErrors === 'object' ? Object.values(issues.fieldErrors) : [];

  for (const messages of fieldErrors) {
    const message = firstString(messages);

    if (message) {
      return message;
    }
  }

  return firstString(issues?.formErrors);
};

/**
 * Returns the message to show a user for an API error response, or undefined when the response
 * carries nothing usable (callers then show their own context-specific fallback).
 */
export const resolveApiErrorMessage = (payload: unknown, status?: number): string | undefined => {
  const data = (payload && typeof payload === 'object' ? payload : {}) as ApiErrorPayload;
  const code = typeof data.code === 'string' ? data.code : undefined;
  const message = typeof data.message === 'string' ? data.message.trim() : '';

  if (code && API_ERROR_MESSAGES_RO[code]) {
    return API_ERROR_MESSAGES_RO[code];
  }

  if (message === VALIDATION_FAILED_MESSAGE) {
    return firstValidationIssue(data.issues) ?? 'Datele trimise nu sunt valide. Verifică câmpurile și încearcă din nou.';
  }

  if ((status !== undefined && status >= 500 && !message) || message === INTERNAL_ERROR_MESSAGE) {
    return 'A apărut o eroare pe server. Încearcă din nou în câteva momente.';
  }

  return message || undefined;
};
