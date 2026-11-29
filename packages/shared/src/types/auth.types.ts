import type { USER_ROLES } from '../constants/index.js';
import type { PlanType } from './organization.types.js';

export type UserRole = (typeof USER_ROLES)[number];

export type AuthenticatedUser = {
  id: string;
  email: string;
  role: UserRole;
  organizationId?: string;
  organizationName?: string;
  organizationSlug?: string;
  organizationPlan?: PlanType;
};

export type AuthUser = AuthenticatedUser & {
  fullName?: string;
};

export type JwtPayload = AuthenticatedUser;

export type LoginPayload = {
  email: string;
  password: string;
  organizationSlug?: string;
};

export type AuthSession = {
  accessToken: string;
  user: AuthUser;
};

/** Which demo logins the backend currently accepts; clients show demo buttons only for these. */
export type DemoLoginOptions = {
  admin: boolean;
  driver: boolean;
  superAdmin: boolean;
};
