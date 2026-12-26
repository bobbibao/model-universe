import { Inject, Injectable } from '@nestjs/common';
import { assertQuote, type IQuoteContent, type ISignedQuote, signQuote } from '../../../domain/cart/cart-quote.js';
import { CHECKOUT_OPTIONS, type ICheckoutOptions } from '../../checkout/ports/checkout-options.interface.js';

@Injectable()
export class QuoteSigner {
  constructor(@Inject(CHECKOUT_OPTIONS) private readonly options: ICheckoutOptions) {}

  sign(content: IQuoteContent): ISignedQuote {
    return signQuote(content, this.options.quoteKey, new Date());
  }

  /** Throws when the customer has to look at the cart and confirm again. */
  assertCurrent(quoteId: string, content: IQuoteContent): void {
    assertQuote(quoteId, content, this.options.quoteKey, new Date());
  }
}
