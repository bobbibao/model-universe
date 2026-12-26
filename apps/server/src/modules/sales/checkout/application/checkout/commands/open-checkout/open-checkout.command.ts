import { Command } from '@nestjs/cqrs';
import type { INewOrder } from '../../../../../orders/index.js';
import type { Locale } from '../../../../../payments/index.js';
import type { ICheckoutRequest } from '../../../../domain/checkout/checkout-request.js';

/** Holds the goods and opens the QR payment; answers with the checkout. The same key again is the same checkout. */
export class OpenCheckoutCommand extends Command<number> {
  constructor(
    readonly customerUserId: number,
    readonly requestKey: string,
    readonly request: ICheckoutRequest,
    readonly options: {
      readonly quoteId: string | null;
      readonly locale: Locale;
      readonly visit: Pick<INewOrder, 'attribution' | 'hasMarketingConsent'>;
    },
  ) {
    super();
  }
}
