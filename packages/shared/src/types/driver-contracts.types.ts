import type { DriverOnboardingCreateInput, DriverOnboardingReviewInput, DriverSchema } from '../schemas/driver.schema.js';
import type { Driver } from './driver.types.js';

export type CreateDriverRequest = DriverOnboardingCreateInput;
export type UpdateDriverRequest = Partial<DriverSchema>;
export type DriverOnboardingDraftRequest = Partial<DriverOnboardingCreateInput> & {
  onboardingStep?: number;
};
export type ReviewDriverRequest = DriverOnboardingReviewInput;

export type DriverOnboardingStatusResponse = {
  driver: Driver;
  currentStep: number;
  resumeStep: number;
  documentsComplete: boolean;
  vehicleAssigned: boolean;
  canActivate: boolean;
  canDeactivate: boolean;
  canDelete: boolean;
  hasActiveRide: boolean;
};
