import { type IVoucherPolicy, listPriceVnd } from '@mu/domain';

export interface IPriceEvidence {
  readonly listPriceVnd: number;
  /** S, which the list price normally follows. */
  readonly sellingPriceVnd: number | null;
  /** `false` while the shop sells at S without a real list price. */
  readonly isListPriceVerified: boolean;
  /** Of the price record a second admin approved. */
  readonly approvedPriceVnd: number | null;
}

/** Whether vouchers may be computed from this price; without a price the shop stands for, every code is refused. */
export const isTrustedListPrice = (
  { listPriceVnd: priceVnd, sellingPriceVnd, isListPriceVerified, approvedPriceVnd }: IPriceEvidence,
  approval: IVoucherPolicy['pricingApproval'],
): boolean => {
  if (sellingPriceVnd && priceVnd === listPriceVnd(sellingPriceVnd)) return true;
  if (!isListPriceVerified) return false;
  return approvedPriceVnd === null ? approval === 'recorded' : approvedPriceVnd === priceVnd;
};
