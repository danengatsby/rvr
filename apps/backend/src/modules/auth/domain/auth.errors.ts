import { NotFoundError, UnauthorizedError } from '@/shared/domain/domain.error';

export class InvalidCredentialsError extends UnauthorizedError {
  constructor() {
    super('Invalid credentials', 'INVALID_CREDENTIALS');
  }
}

export class RefreshTokenMissingError extends UnauthorizedError {
  constructor() {
    super('Refresh token missing', 'REFRESH_TOKEN_MISSING');
  }
}

export class RefreshTokenInvalidError extends UnauthorizedError {
  constructor() {
    super('Refresh token invalid', 'REFRESH_TOKEN_INVALID');
  }
}

export class UserInactiveError extends UnauthorizedError {
  constructor() {
    super('User is inactive', 'USER_INACTIVE');
  }
}

export class AuthUserNotFoundError extends NotFoundError {
  constructor(userId: string) {
    super(`User ${userId} was not found`, 'USER_NOT_FOUND');
  }
}

export class DemoLoginDisabledError extends UnauthorizedError {
  constructor() {
    super('Demo login is disabled', 'DEMO_LOGIN_DISABLED');
  }
}

export class DemoUserNotFoundError extends NotFoundError {
  constructor(email: string) {
    super(`Demo user ${email} was not found`, 'DEMO_USER_NOT_FOUND');
  }
}
