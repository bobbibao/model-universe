import { HOLD_DAYS, minimumHoldVnd } from '@mu/domain';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { HOLD_RULE_VERSION, HOLD_TERMS } from '../../../domain/hold-terms.js';
import { PoliciesFacade } from '../../../../../operations/policies/index.js';
import { HoldOffers } from '../../services/hold.offers.js';
import { canBeHeld } from '../../services/holdable.js';
import { type IHoldQuote, QuoteHoldQuery } from './quote-hold.query.js';

@QueryHandler(QuoteHoldQuery)
export class QuoteHoldHandler implements IQueryHandler<QuoteHoldQuery> {
  constructor(
    private readonly offers: HoldOffers,
    private readonly policies: PoliciesFacade,
  ) {}

  async execute({ customerUserId, request }: QuoteHoldQuery): Promise<IHoldQuote> {
    const [{ item, merchandiseVnd, benefits, totalVnd }, policy] = await Promise.all([
      this.offers.quote(customerUserId, request),
      this.policies.findLatest('reservation'),
    ]);
    return {
      // Nobody agrees to a deposit that the shop does not take yet.
      canBeHeld: canBeHeld(item) && policy?.settings.ruleVersion === HOLD_RULE_VERSION,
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
