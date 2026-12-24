import { Command } from '@nestjs/cqrs';
import type { INewSaleRefund, ISaleRefund } from '../../ports/sale-refund.repository.interface.js';

/** Staff already sent money back for a delivered order, without a return. The same refund again is booked once. */
export class RefundSaleCommand extends Command<ISaleRefund> {
  constructor(readonly refund: INewSaleRefund) {
    super();
  }
}
