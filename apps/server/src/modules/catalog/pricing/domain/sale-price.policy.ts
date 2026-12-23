import { discountedPriceVnd, isSafeSalePercent } from '@mu/domain';

/** Marks the discounts of the shop's own sale events, followed by the id of the event. */
const SALE_EVENT_REF = 'store-sale:';

export interface IPricedItem {
  readonly id: number;
  readonly partnerId: number | null;
  readonly listPriceVnd: number;
  readonly importPriceVnd: number;
}

export interface IDiscount {
  readonly percent: number;
  readonly endsAt: Date;
  readonly campaignRef: string | null;
}

export interface ISalePrice {
  /** What the customer pays for one unit, before vouchers. */
  readonly salePriceVnd: number;
  /** 0 without a running discount. */
  readonly discountPercent: number;
  readonly discountEndsAt: Date | null;
  readonly saleEventId: number | null;
}

/**
 * The highest of the running discounts. One of a sale event counts only on the shop's own goods and only while it
 * leaves the profit floor: the price or the cost may have changed since the event was planned.
 */
export const salePrice = (item: IPricedItem, unitCostVnd: number, running: readonly IDiscount[]): ISalePrice => {
  let best: IDiscount | undefined;
  for (const discount of running) {
    const isAllowed =
      !discount.campaignRef?.startsWith(SALE_EVENT_REF) ||
      (item.partnerId === null && isSafeSalePercent(item.listPriceVnd, unitCostVnd, discount.percent));
    if (isAllowed && discount.percent > (best?.percent ?? 0)) best = discount;
  }
  return {
    salePriceVnd: best ? discountedPriceVnd(item.listPriceVnd, best.percent) : item.listPriceVnd,
    discountPercent: best?.percent ?? 0,
    discountEndsAt: best?.endsAt ?? null,
    saleEventId: best?.campaignRef?.startsWith(SALE_EVENT_REF)
      ? Number(best.campaignRef.slice(SALE_EVENT_REF.length))
      : null,
  };
};
