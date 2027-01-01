import type { IResaleCandidate } from '@mu/domain';
import { Query } from '@nestjs/cqrs';
import type { IVoucherLimits, pricesForMember } from '../../../../domain/coupons/voucher-calculator.policy.js';

interface IKnownAmounts {
  readonly buybackVnd?: number | undefined;
  readonly targetMemberVnd?: number | undefined;
  readonly sku?: string | undefined;
}

export interface ICalculatorView {
  /** Selling prices for which the shop would pay this to buy the product. */
  readonly resaleCandidates: readonly IResaleCandidate[];
  readonly memberPrice: ReturnType<typeof pricesForMember> | null;
  /** Needs an approved SKU above the automatic price range. */
  readonly limits: IVoucherLimits | null;
}

/** The price and voucher calculator of the admin. It saves nothing. */
export class CalculateVoucherLimitsQuery extends Query<ICalculatorView> {
  constructor(readonly amounts: IKnownAmounts) {
    super();
  }
}
