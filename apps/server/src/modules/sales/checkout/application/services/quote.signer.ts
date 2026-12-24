import { Inject, Injectable } from '@nestjs/common';
import { type IQuoteContent, type ISignedQuote, signQuote } from '../../domain/cart-quote.js';
import { QUOTE_KEY, type QuoteKey } from '../ports/quote-key.interface.js';

@Injectable()
export class QuoteSigner {
  constructor(@Inject(QUOTE_KEY) private readonly key: QuoteKey) {}

  sign(content: IQuoteContent): ISignedQuote {
    return signQuote(content, this.key, new Date());
  }
}
