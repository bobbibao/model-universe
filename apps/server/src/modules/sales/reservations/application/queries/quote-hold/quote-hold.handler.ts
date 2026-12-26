import { HOLD_DAYS, minimumHoldVnd } from '@mu/domain';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { HOLD_RULE_VERSION, HOLD_TERMS } from '../../../domain/hold-terms.js';
import { HoldOffers } from '../../services/hold.offers.js';
import { canBeHeld } from '../../services/holdable.js';
import { type IHoldQuote, QuoteHoldQuery } from './quote-hold.query.js';

@QueryHandler(QuoteHoldQuery)
export class QuoteHoldHandler implements IQueryHandler<QuoteHoldQuery> {
  constructor(private readonly offers: HoldOffers) {}

  async execute({ customerUserId, request }: QuoteHoldQuery): Promise<IHoldQuote> {
    const { item, merchandiseVnd, benefits, totalVnd } = await this.offers.quote(customerUserId, request);
    return {
      canBeHeld: canBeHeld(item),
      totalVnd,
      merchandiseVnd,
      discountVnd: benefits.discountVnd,
      voucherRefusal: benefits.voucherRefusal,
      minimumInitialVnd: minimumHoldVnd(totalVnd),
      ruleVersion: HOLD_RULE_VERSION,
      terms: HOLD_TERMS,
      days: HOLD_DAYS,
    };
  }
}
