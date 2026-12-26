import { shopDate } from '../missions/daily-games.policy.js';

const DAY_MS = 86_400_000;

/** What needs a look by a person. The first 100 of each. */
export interface IPromotionProblems {
  /** Orders that lose money after their benefits. */
  readonly negativeProfitOrderIds: readonly number[];
  readonly doubleEarnedOrderIds: readonly number[];
  /** The price changed after its approval, so codes refuse these products. */
  readonly changedPriceProductIds: readonly number[];
}

/** The promotions of one day of the shop. The names are those of the reports today's shop saved. */
export interface IPromotionReport {
  readonly from: string;
  readonly to: string;
  readonly policyVersion: number | null;
  readonly orders: {
    readonly orders: number;
    readonly cancelled: number;
    readonly withBenefits: number;
    readonly stackValid: number;
    readonly voucherOnly: number;
    readonly voucherDiscountVnd: number;
    readonly rankDiscountVnd: number;
    readonly shippingDiscountVnd: number;
  };
  readonly points: {
    readonly earned: number;
    readonly reversed: number;
    readonly redeemed: number;
    /** Set aside for the points earned that day. */
    readonly reserveVnd: number;
    readonly availablePoints: number;
    readonly membersInDebt: number;
  };
  readonly problems: IPromotionProblems;
}

/** The day of the shop before `now`. */
export const previousShopDay = (now: Date) => {
  const day = shopDate(new Date(now.getTime() - DAY_MS));
  const start = new Date(`${day}T00:00:00+07:00`);
  return { day, start, end: new Date(start.getTime() + DAY_MS) };
};

export const countProblems = (problems: IPromotionProblems): number =>
  problems.negativeProfitOrderIds.length +
  problems.doubleEarnedOrderIds.length +
  problems.changedPriceProductIds.length;
