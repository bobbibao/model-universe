import { DomainError } from '../domain.error.js';

export class ConflictError extends DomainError {
  readonly code = 'conflict';
}
