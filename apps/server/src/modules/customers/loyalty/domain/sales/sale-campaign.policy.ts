import { isSafeSalePercent, MAX_SALE_PERCENT } from '@mu/domain';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { shopDate } from '../missions/daily-games.policy.js';

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const MAX_DAYS = 90;
/** A weekly sale of 10% or less is no news: the member price takes off as much. */
const WEEKLY_ABOVE_PERCENT = 10;

/** One of the shop's own products in stock. */
export interface ISaleGoods {
  readonly productId: number;
  readonly sku: string;
  readonly listPriceVnd: number;
  /** 0 when the shop does not know it. */
  readonly unitCostVnd: number;
  readonly stock: number;
  /** Since the last receipt. */
  readonly ageDays: number;
  /** Of the discount that runs now. */
  readonly discountPercent: number;
}

/** A product of a campaign with the price and cost the decision was made on. */
export interface IPlannedSale {
  readonly id: number;
  readonly sku: string;
  readonly percent: number;
  readonly price: number;
  readonly costVnd: number;
  readonly ageDays?: number;
}

export interface INewSaleCampaign {
  /** Of the request or the week: the same key is the same campaign. */
  readonly key: string;
  readonly kind: 'manual' | 'weekly';
  readonly title: string;
  readonly description: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly createdByUserId: number | null;
  readonly products: readonly IPlannedSale[];
}

export interface ISaleCampaign extends INewSaleCampaign {
  readonly id: number;
  readonly revokedAt: Date | null;
  readonly createdAt: Date;
}

/** Puts slow sellers on sale each week by itself. */
export interface IWeeklySaleRule {
  readonly enabled: boolean;
  readonly minAgeDays: number;
  readonly productLimit: number;
  readonly maxPercent: number;
}

export const DEFAULT_WEEKLY_RULE: IWeeklySaleRule = {
  enabled: false,
  minAgeDays: 60,
  productLimit: 12,
  maxPercent: MAX_SALE_PERCENT,
};

/** How `pricing` knows the discounts of a campaign. */
export const discountRefOf = (campaignId: number): string => `store-sale:${campaignId}`;

export const assertPeriod = (startsAt: Date, endsAt: Date, now: Date): void => {
  const lengthMs = endsAt.getTime() - startsAt.getTime();
  if (lengthMs <= 0 || lengthMs > MAX_DAYS * DAY_MS || endsAt <= now)
    throw new InvalidRequestError(`A sale ends in the future and lasts at most ${MAX_DAYS} days.`, {
      reason: 'SALE_PERIOD_INVALID',
    });
};

const planned = ({ productId, sku, listPriceVnd, unitCostVnd }: ISaleGoods, percent: number): IPlannedSale => ({
  id: productId,
  sku,
  percent,
  price: listPriceVnd,
  costVnd: unitCostVnd,
});

/** Throws unless every product keeps the profit floor at this percentage. */
export const planSale = (goods: readonly ISaleGoods[], percent: number): IPlannedSale[] => {
  const unsafe = goods.filter(
    ({ listPriceVnd, unitCostVnd }) => !isSafeSalePercent(listPriceVnd, unitCostVnd, percent),
  );
  if (unsafe.length)
    throw new ConflictError(
      `Too low a price, or an unknown cost: ${unsafe
        .slice(0, 8)
        .map(({ sku }) => sku)
        .join(', ')}.`,
      { reason: 'SALE_BELOW_PROFIT_FLOOR' },
    );
  return goods.map((item) => planned(item, percent));
};

/** The deepest discount above `above` percent that keeps the profit floor; 0 when there is none. */
const deepestPercent = (
  { listPriceVnd, unitCostVnd }: Pick<ISaleGoods, 'listPriceVnd' | 'unitCostVnd'>,
  upTo: number,
  above: number,
): number => {
  for (let percent = upTo; percent > above; percent--)
    if (isSafeSalePercent(listPriceVnd, unitCostVnd, percent)) return percent;
  return 0;
};

export const maximumPercent = (goods: Pick<ISaleGoods, 'listPriceVnd' | 'unitCostVnd'>): number =>
  deepestPercent(goods, MAX_SALE_PERCENT, 0);

/** The longer it lies in the shop, the deeper the discount. */
export const weeklyPercent = (goods: ISaleGoods, maxPercent: number): number => {
  const wanted = goods.ageDays >= 120 ? 25 : goods.ageDays >= 90 ? 20 : 15;
  return deepestPercent(goods, Math.min(maxPercent, wanted), WEEKLY_ABOVE_PERCENT);
};

/** The oldest goods that are not on sale already. */
export const planWeeklySale = (goods: readonly ISaleGoods[], rule: IWeeklySaleRule): IPlannedSale[] =>
  goods
    .filter(({ ageDays, discountPercent }) => ageDays >= rule.minAgeDays && discountPercent === 0)
    .map((item) => ({ item, percent: weeklyPercent(item, rule.maxPercent) }))
    .filter(({ percent }) => percent > 0)
    .toSorted(({ item: a }, { item: b }) => b.ageDays - a.ageDays || b.stock - a.stock || a.productId - b.productId)
    .slice(0, rule.productLimit)
    .map(({ item, percent }) => ({ ...planned(item, percent), ageDays: item.ageDays }));

/** The week of the shop starts on Monday. */
export const saleWeek = (now: Date) => {
  const midnight = new Date(`${shopDate(now)}T00:00:00+07:00`);
  const daysSinceMonday = (new Date(`${shopDate(now)}T00:00:00Z`).getUTCDay() + 6) % 7;
  const startsAt = new Date(midnight.getTime() - daysSinceMonday * DAY_MS);
  return {
    key: `weekly:${startsAt.toISOString()}`,
    title: `Ưu đãi tuần ${shopDate(startsAt)}`,
    endsAt: new Date(startsAt.getTime() + WEEK_MS),
  };
};

export type SaleEventStatus = 'upcoming' | 'running' | 'ended';

export const statusOf = ({ startsAt, endsAt, revokedAt }: ISaleCampaign, now: Date): SaleEventStatus => {
  if (revokedAt || endsAt <= now) return 'ended';
  return startsAt > now ? 'upcoming' : 'running';
};
