import { DomainError } from '../domain.error.js';

export class NotFoundError extends DomainError {
  readonly code = 'not_found';
}
