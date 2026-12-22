import { DomainError } from '../domain.error.js';

export class InvalidRequestError extends DomainError {
  readonly code = 'invalid_request';
}
