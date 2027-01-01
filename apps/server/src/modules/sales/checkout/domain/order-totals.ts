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

const totalOf = ({ subtotalVnd, discountVnd, shippingFeeVnd, shippingDiscountVnd }: ICartAmounts): number =>
  subtotalVnd - discountVnd + shippingFeeVnd - shippingDiscountVnd;

/** The least a deposit is. The shop pays the carrier even for a refused parcel, and the carrier collects only up to its limit. */
const depositFloorVnd = (amounts: ICartAmounts, codLimitVnd: number | null): number => {
  const totalVnd = totalOf(amounts);
  const beyondCodVnd = codLimitVnd === null ? 0 : Math.max(0, totalVnd - codLimitVnd);
  return Math.max(beyondCodVnd, Math.min(amounts.shippingFeeVnd, totalVnd));
};

/** The deposit an order of these goods allows. `codLimitVnd` as in `orderTotals`. */
export const depositOf = (amounts: ICartAmounts, codLimitVnd: number | null): number =>
  depositDueVnd(totalOf(amounts), amounts.subtotalVnd - amounts.discountVnd, depositFloorVnd(amounts, codLimitVnd));

/** `codLimitVnd`: the most the carrier collects on delivery; `null` without a carrier. */
export const orderTotals = (
  amounts: ICartAmounts,
  { paymentPlan, depositVnd, expectedTotalVnd }: IPaymentChoice,
  codLimitVnd: number | null,
): IOrderTotals => {
  const { subtotalVnd, discountVnd } = amounts;
  if (!Number.isSafeInteger(subtotalVnd) || subtotalVnd < 1 || subtotalVnd > MAX_VND)
    throw new InvalidRequestError('The goods cost more than one order can hold.');
  const totalVnd = totalOf(amounts);
  if (expectedTotalVnd !== totalVnd)
    throw new ConflictError('The price changed. Review and confirm the latest quote.', { reason: 'PRICE_CHANGED' });
  const deposit = depositOf(amounts, codLimitVnd);
  const floorVnd = depositFloorVnd(amounts, codLimitVnd);
  const upfront = upfrontDueVnd(paymentPlan, totalVnd, depositVnd ?? undefined, subtotalVnd - discountVnd, floorVnd);
  if (upfront === null)
    throw new InvalidRequestError(`The deposit is ${deposit} VND, or pay the full ${totalVnd} VND.`, {
      reason: 'DEPOSIT_INVALID',
    });
  return { ...amounts, totalVnd, upfrontDueVnd: upfront, depositDueVnd: deposit };
};
