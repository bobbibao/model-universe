import { Query } from '@nestjs/cqrs';
import type { ICouponSupply } from '../../../../domain/coupons/coupon.entity.js';
import type { Mission } from '../../../../domain/missions/mission.policy.js';
import type { ISaleEventView } from '../../../sales/queries/sale-event.view.js';
import type { IVoucherView } from '../voucher.view.js';

/** A voucher to save first. */
interface IDropView extends Omit<IVoucherView, 'code'>, Pick<ICouponSupply, 'claimLimit'> {
  /** Hidden until the member saves the voucher. */
  readonly code: null;
  /** How many members can still save it; `null` without a limit. */
  readonly remaining: number | null;
}

export interface IPromotionsView {
  /** The owner approved the loyalty rules, so check-in, wheel and missions give points. */
  readonly loyaltyOpen: boolean;
  /** Codes everybody can type. */
  readonly standing: readonly IVoucherView[];
  readonly drops: readonly IDropView[];
  readonly wheelPrizes: readonly string[];
  readonly missions: readonly { readonly key: Mission; readonly points: number }[];
  /** With up to 12 products each. */
  readonly events: readonly ISaleEventView[];
}

/** The promotions page as everybody sees it. */
export class GetPromotionsQuery extends Query<IPromotionsView> {}
