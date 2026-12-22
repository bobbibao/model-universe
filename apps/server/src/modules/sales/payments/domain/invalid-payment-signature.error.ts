import { DomainError } from '../../../../common/domain/domain.error.js';

export class InvalidPaymentSignatureError extends DomainError {
  readonly code = 'unauthorized';
}
