import { InvalidRequestError } from '#common/domain/errors.js';

export interface IPartSale {
  readonly priceVnd: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
}

/** The most one discount of the shop takes off. */
const MAX_DISCOUNT_PERCENT = 90;
const FULL_BPS = 10_000;

/** The percentage that gives exactly the sale price: discounts of the shop are kept as percentages. */
export const discountPercentOf = (listPriceVnd: number, salePriceVnd: number): number =>
  ((listPriceVnd - salePriceVnd) / listPriceVnd) * 100;

export const assertSale = (listPriceVnd: number, { priceVnd, startsAt, endsAt }: IPartSale): void => {
  if (startsAt >= endsAt) throw new InvalidRequestError('A sale ends after it starts.', { reason: 'SALE_PERIOD' });
  if (priceVnd >= listPriceVnd)
    throw new InvalidRequestError('The sale price is below the list price.', { reason: 'SALE_PRICE_TOO_HIGH' });
  if (discountPercentOf(listPriceVnd, priceVnd) > MAX_DISCOUNT_PERCENT)
    throw new InvalidRequestError(`A sale takes off at most ${MAX_DISCOUNT_PERCENT}%.`, {
      reason: 'SALE_PRICE_TOO_LOW',
    });
};

export interface IExpectedProfit {
  /** What the customer pays less the price of the latest receipt; the costs of running the shop are not in it. */
  readonly grossProfitVnd: number;
  /** Of what the customer pays, in hundredths of a percent; `null` for a part that costs nothing. */
  readonly marginBps: number | null;
}

/** `null` while the cost is unknown. */
export const expectedProfit = (paidVnd: number, costVnd: number | null): IExpectedProfit | null => {
  if (costVnd === null) return null;
  const grossProfitVnd = paidVnd - costVnd;
  return { grossProfitVnd, marginBps: paidVnd > 0 ? Math.round((grossProfitVnd * FULL_BPS) / paidVnd) : null };
};
