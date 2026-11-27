import {
  DRIVER_ONBOARDING_DOCUMENT_TYPES,
  DRIVER_REQUIRED_ONBOARDING_DOCUMENT_TYPES,
  type DriverDocumentType,
} from '@taxi/shared';

export type OnboardingDocumentType = (typeof DRIVER_ONBOARDING_DOCUMENT_TYPES)[number];

export const DRIVER_ONBOARDING_STEPS = [
  { id: 1, label: 'Date personale' },
  { id: 2, label: 'Documente' },
  { id: 3, label: 'Vehicul' },
  { id: 4, label: 'Revizie admin' },
] as const;

export const DRIVER_ONBOARDING_DOCUMENT_LABELS: Record<OnboardingDocumentType, string> = {
  IDENTITY_CARD: 'Carte de identitate',
  DRIVER_LICENSE: 'Permis de conducere',
  TAXI_AUTHORIZATION: 'Autorizație taxi',
  MEDICAL_CERTIFICATE: 'Adeverință medicală',
  CRIMINAL_RECORD: 'Cazier judiciar',
  CONTRACT: 'Contract semnat',
};

export const DRIVER_REQUIRED_DOCUMENT_OPTIONS = DRIVER_REQUIRED_ONBOARDING_DOCUMENT_TYPES.map((type) => ({
  type,
  label: DRIVER_ONBOARDING_DOCUMENT_LABELS[type],
})) as ReadonlyArray<{
  type: OnboardingDocumentType;
  label: string;
}>;

export const DRIVER_OPTIONAL_DOCUMENT_OPTIONS = DRIVER_ONBOARDING_DOCUMENT_TYPES.filter(
  (type) => !(DRIVER_REQUIRED_ONBOARDING_DOCUMENT_TYPES as readonly string[]).includes(type)
).map((type) => ({
  type,
  label: DRIVER_ONBOARDING_DOCUMENT_LABELS[type],
})) as ReadonlyArray<{
  type: OnboardingDocumentType;
  label: string;
}>;

export const isOnboardingDocumentType = (value: DriverDocumentType): value is OnboardingDocumentType =>
  DRIVER_ONBOARDING_DOCUMENT_TYPES.includes(value as OnboardingDocumentType);
