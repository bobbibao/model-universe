import { DomainError } from '#common/domain/domain.error.js';

export class OutOfStockError extends DomainError {
  readonly code = 'conflict';

  constructor(readonly productId: number) {
    super(`Product ${productId} is sold out or has fewer left than requested.`, { reason: 'OUT_OF_STOCK' });
  }
}
