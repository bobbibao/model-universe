import { DomainError } from '../domain.error.js';

export class UnauthorizedError extends DomainError {
  readonly code = 'unauthorized';
}
