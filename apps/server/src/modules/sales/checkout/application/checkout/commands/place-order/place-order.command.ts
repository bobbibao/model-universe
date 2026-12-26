import { Command } from '@nestjs/cqrs';
import type { INewOrder } from '../../../../../orders/index.js';
import type { ICheckoutRequest } from '../../../../domain/checkout/checkout-request.js';

/**
 * Places an order that waits for a transfer the customer makes by hand; the way to order while online payment is off.
 * Answers with the order. The same key again is the same order.
 */
export class PlaceOrderCommand extends Command<number> {
  constructor(
    readonly customerUserId: number,
    readonly requestKey: string,
    readonly request: ICheckoutRequest,
    readonly options: {
      readonly quoteId: string | null;
      readonly visit: Pick<INewOrder, 'attribution' | 'hasMarketingConsent'>;
    },
  ) {
    super();
  }
}
