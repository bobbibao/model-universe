import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ShippingFacade } from '../../../../../shipping/index.js';
import { DeliveryPlanner } from '../../services/delivery.planner.js';
import { type IDeliveryOffer, QuoteDeliveryQuery } from './quote-delivery.query.js';

/** The same quote the order will use. */
@QueryHandler(QuoteDeliveryQuery)
export class QuoteDeliveryHandler implements IQueryHandler<QuoteDeliveryQuery> {
  constructor(
    private readonly shipping: ShippingFacade,
    private readonly planner: DeliveryPlanner,
  ) {}

  async execute({ items, address }: QuoteDeliveryQuery): Promise<IDeliveryOffer> {
    const confirmed = await this.shipping.confirmAddress(address);
    const { feeVnd, carrier, options, source, plan } = await this.planner.quote(items, confirmed);
    return { feeVnd, carrier, options, source, parcels: plan.parcels.length };
  }
}
