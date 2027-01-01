import { DomainError } from './domain.error.js';

export class InvalidRequestError extends DomainError {
  readonly code = 'invalid_request';
}

export class UnauthorizedError extends DomainError {
  readonly code = 'unauthorized';
}

export class ForbiddenError extends DomainError {
  readonly code = 'forbidden';
}

export class NotFoundError extends DomainError {
  readonly code = 'not_found';
}

export class ConflictError extends DomainError {
  readonly code = 'conflict';
}

export class UnavailableError extends DomainError {
  readonly code = 'unavailable';
}
