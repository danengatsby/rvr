export class DomainError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode = 400
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

export class DomainValidationError extends DomainError {
  constructor(message: string, code = 'DOMAIN_VALIDATION_ERROR') {
    super(message, code, 400);
  }
}

export class NotFoundError extends DomainError {
  constructor(message: string, code = 'RESOURCE_NOT_FOUND') {
    super(message, code, 404);
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'Unauthorized', code = 'UNAUTHORIZED') {
    super(message, code, 401);
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'Forbidden', code = 'FORBIDDEN') {
    super(message, code, 403);
  }
}

export class ConflictError extends DomainError {
  constructor(message: string, code = 'CONFLICT') {
    super(message, code, 409);
  }
}

export class UnprocessableEntityError extends DomainError {
  constructor(message: string, code = 'UNPROCESSABLE_ENTITY') {
    super(message, code, 422);
  }
}

export class ServiceUnavailableError extends DomainError {
  constructor(message = 'Service unavailable', code = 'SERVICE_UNAVAILABLE') {
    super(message, code, 503);
  }
}
