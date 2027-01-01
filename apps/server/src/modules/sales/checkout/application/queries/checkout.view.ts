import type { ICheckoutPayment } from '../../../payments/index.js';
import type { IShippingQuote } from '../../../shipping/index.js';
import type { CheckoutSession, ICheckoutSession } from '../../domain/checkout-session.entity.js';

type Shown =
  | 'id'
  | 'status'
  | 'orderId'
  | 'subtotalVnd'
  | 'discountVnd'
  | 'shippingFeeVnd'
  | 'shippingDiscountVnd'
  | 'totalVnd'
  | 'upfrontDueVnd'
  | 'depositDueVnd'
  | 'expiresAt';

export interface ICheckoutView extends Pick<ICheckoutSession, Shown>, ICheckoutPayment {
  readonly paymentPlan: 'deposit' | 'full';
  /** The customer comes to see and take the goods at the shop. */
  readonly isPickup: boolean;
  /** Paid in cash on delivery, or at the shop. */
  readonly balanceVnd: number;
  /** The page counts down against the clock of the server. */
  readonly serverTime: Date;
  readonly carrierName: string | null;
}

export const toCheckoutView = ({ props }: CheckoutSession, payment: ICheckoutPayment): ICheckoutView => {
  const quote = props.shippingQuote as Pick<IShippingQuote, 'carrier'> | null;
  return {
    id: props.id,
    status: props.status,
    orderId: props.orderId,
    subtotalVnd: props.subtotalVnd,
    discountVnd: props.discountVnd,
    shippingFeeVnd: props.shippingFeeVnd,
    shippingDiscountVnd: props.shippingDiscountVnd,
    totalVnd: props.totalVnd,
    upfrontDueVnd: props.upfrontDueVnd,
    depositDueVnd: props.depositDueVnd,
    balanceVnd: props.totalVnd - props.upfrontDueVnd,
    isPickup: props.plan.meetingPlace !== null,
    paymentPlan: props.request.paymentPlan,
    expiresAt: props.expiresAt,
    serverTime: new Date(),
    carrierName: quote?.carrier?.carrierName ?? null,
    ...payment,
  };
};
