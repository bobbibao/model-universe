import { DomainError } from '../domain.error.js';

export class UnavailableError extends DomainError {
  readonly code = 'unavailable';
}
