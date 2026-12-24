import { depositDueVnd, type PaymentPlan, upfrontDueVnd } from '@mu/domain';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';

const MAX_VND = 2_147_483_647;

export interface ICartAmounts {
  readonly subtotalVnd: number;
  readonly discountVnd: number;
  readonly shippingFeeVnd: number;
  readonly shippingDiscountVnd: number;
}

export interface IPaymentChoice {
  readonly paymentPlan: PaymentPlan;
  /** What the page showed as the deposit; left out, the shop computes it. */
  readonly depositVnd: number | null;
  /** The total the customer confirmed. */
  readonly expectedTotalVnd: number;
}

export interface IOrderTotals extends ICartAmounts {
  readonly totalVnd: number;
  /** What has to arrive before the order ships. */
  readonly upfrontDueVnd: number;
  /** The deposit this order allows, whatever plan was chosen. */
  readonly depositDueVnd: number;
}

/** `codLimitVnd`: the most the carrier collects on delivery; `null` without a carrier. */
export const orderTotals = (
  amounts: ICartAmounts,
  { paymentPlan, depositVnd, expectedTotalVnd }: IPaymentChoice,
  codLimitVnd: number | null,
): IOrderTotals => {
  const { subtotalVnd, discountVnd, shippingFeeVnd, shippingDiscountVnd } = amounts;
  if (!Number.isSafeInteger(subtotalVnd) || subtotalVnd < 1 || subtotalVnd > MAX_VND)
    throw new InvalidRequestError('The goods cost more than one order can hold.');
  const merchandiseVnd = subtotalVnd - discountVnd;
  const totalVnd = merchandiseVnd + shippingFeeVnd - shippingDiscountVnd;
  if (expectedTotalVnd !== totalVnd)
    throw new ConflictError('The price changed. Review and confirm the latest quote.', { reason: 'PRICE_CHANGED' });
  // The shop pays the carrier even for a refused parcel, and the carrier collects only up to its limit.
  const beyondCodVnd = codLimitVnd === null ? 0 : Math.max(0, totalVnd - codLimitVnd);
  const floorVnd = Math.max(beyondCodVnd, Math.min(shippingFeeVnd, totalVnd));
  const deposit = depositDueVnd(totalVnd, merchandiseVnd, floorVnd);
  const upfront = upfrontDueVnd(paymentPlan, totalVnd, depositVnd ?? undefined, merchandiseVnd, floorVnd);
  if (upfront === null)
    throw new InvalidRequestError(`The deposit is ${deposit} VND, or pay the full ${totalVnd} VND.`, {
      reason: 'DEPOSIT_INVALID',
    });
  return { ...amounts, totalVnd, upfrontDueVnd: upfront, depositDueVnd: deposit };
};
