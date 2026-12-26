import { Command } from '@nestjs/cqrs';
import type { IDirectSaleRequest } from '../../../../domain/direct-sales/direct-sale.js';

/** Staff sell goods themselves. Answers with the order; the same key again is the same order. */
export class SellDirectlyCommand extends Command<number> {
  constructor(
    readonly staffUserId: number,
    readonly requestKey: string,
    readonly request: IDirectSaleRequest,
  ) {
    super();
  }
}
