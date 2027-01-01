import { Query } from '@nestjs/cqrs';
import type { ICouponSupply } from '../../../../domain/coupons/coupon.entity.js';
import type { IWheelPrize } from '../../../../domain/points/wheel.policy.js';
import type { Mission } from '../../../../domain/points/mission.policy.js';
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
  /** In their order on the wheel; none while it is closed. */
  readonly wheelPrizes: readonly Pick<IWheelPrize, 'id' | 'label'>[];
  readonly missions: readonly { readonly key: Mission; readonly points: number }[];
  /** With up to 12 products each. */
  readonly events: readonly ISaleEventView[];
}

/** The promotions page as everybody sees it. */
export class GetPromotionsQuery extends Query<IPromotionsView> {}
