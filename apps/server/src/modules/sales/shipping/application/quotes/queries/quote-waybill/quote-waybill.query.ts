import { Query } from '@nestjs/cqrs';
import type { ICarrierQuote } from '../../../../domain/quotes/carrier-quote.js';
import type { MeasuredPackage } from '../../services/waybill.quoter.js';

/** What each carrier takes for one parcel now, the cheapest first; empty without a key of SuperAI. */
export class QuoteWaybillQuery extends Query<ICarrierQuote[]> {
  constructor(
    readonly orderId: number,
    readonly parcelIndex: number,
    /** `null`: the parcel as planned. */
    readonly measured: MeasuredPackage | null,
  ) {
    super();
  }
}
