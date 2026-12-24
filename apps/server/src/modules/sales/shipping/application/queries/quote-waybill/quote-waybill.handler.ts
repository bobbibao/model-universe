import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { ICarrierQuote } from '../../../domain/carrier-quote.js';
import { WaybillQuoter } from '../../services/waybill.quoter.js';
import { QuoteWaybillQuery } from './quote-waybill.query.js';

@QueryHandler(QuoteWaybillQuery)
export class QuoteWaybillHandler implements IQueryHandler<QuoteWaybillQuery> {
  constructor(private readonly quoter: WaybillQuoter) {}

  execute({ orderId, parcelIndex, measured }: QuoteWaybillQuery): Promise<ICarrierQuote[]> {
    return this.quoter.quote(orderId, parcelIndex, measured);
  }
}
