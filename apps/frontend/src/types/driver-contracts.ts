import type { DriverFormValues } from '@/features/drivers/DriverForm';
import { driverOnboardingCreateSchema, type CreateDriverRequest } from '@taxi/shared';

export type DriverCreateContract = CreateDriverRequest;

type DriverCreateDraft = {
  fullName: string;
  phone: string;
  cnp: string;
  address: string;
  licenseNumber: string;
  licenseCategory: string;
  licenseExpiry: string;
  hiredAt?: string;
};

const collapseWhitespace = (value: string) => value.trim().replace(/\s+/g, ' ');

const normalizePhone = (value: string) => collapseWhitespace(value).replace(/\s+/g, '');

const normalizeCnp = (value?: string) => value?.replace(/\D/g, '') ?? '';

const normalizeAddress = (value?: string) => collapseWhitespace(value ?? '');

const normalizeOptionalDate = (value?: string) => {
  const normalizedValue = value?.trim();
  return normalizedValue ? normalizedValue : undefined;
};

const splitDriverFullName = (fullName: string) => {
  const normalizedFullName = collapseWhitespace(fullName);
  const nameParts = normalizedFullName.split(' ').filter(Boolean);

  if (nameParts.length < 2) {
    throw new Error('Pentru crearea unui șofer nou, introdu numele și prenumele separat în câmpul „Nume complet”.');
  }

  const [firstName, ...lastNameParts] = nameParts;
  const lastName = lastNameParts.join(' ');

  return { firstName, lastName };
};

const buildFallbackDriverEmail = (firstName: string, lastName: string, phone: string) => {
  const emailLocalPart = `${firstName}.${lastName}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .toLowerCase() || 'sofer';
  const emailPhoneSuffix = phone.replace(/\D/g, '').slice(-4) || 'nou';

  return `${emailLocalPart}.${emailPhoneSuffix}@dispatch.local`;
};

const assertRequiredDriverCreateFields = (payload: DriverCreateDraft) => {
  if (!payload.cnp) {
    throw new Error('CNP-ul este obligatoriu pentru crearea unui șofer nou.');
  }

  if (!payload.address) {
    throw new Error('Adresa este obligatorie pentru crearea unui șofer nou.');
  }
};

export const mapDriverFormValuesToOnboardingCreateInput = (
  values: DriverFormValues
): CreateDriverRequest => {
  const { firstName, lastName } = splitDriverFullName(values.fullName);
  const normalizedPhone = normalizePhone(values.phone);
  const normalizedCnp = normalizeCnp(values.cnp);
  const normalizedAddress = normalizeAddress(values.address);
  const draftPayload: DriverCreateDraft = {
    fullName: collapseWhitespace(values.fullName),
    phone: normalizedPhone,
    cnp: normalizedCnp,
    address: normalizedAddress,
    licenseNumber: collapseWhitespace(values.licenseNumber),
    licenseCategory: collapseWhitespace(values.licenseCategory),
    licenseExpiry: values.licenseExpiry,
    hiredAt: normalizeOptionalDate(values.hiredAt),
  };

  assertRequiredDriverCreateFields(draftPayload);

  return driverOnboardingCreateSchema.parse({
    firstName,
    lastName,
    email: buildFallbackDriverEmail(firstName, lastName, normalizedPhone),
    phone: draftPayload.phone,
    cnp: draftPayload.cnp,
    address: draftPayload.address,
    licenseNumber: draftPayload.licenseNumber,
    licenseCategory: draftPayload.licenseCategory,
    licenseExpiry: draftPayload.licenseExpiry,
    hiredAt: draftPayload.hiredAt,
  });
};

export { splitDriverFullName };
