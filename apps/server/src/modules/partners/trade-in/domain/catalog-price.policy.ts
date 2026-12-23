import { InvalidRequestError } from '#common/domain/errors.js';
import { buybackPriceVnd } from './buyback-price.policy.js';
import type { ItemType } from './condition-case.policy.js';

const MAX_SELLING_PRICE_VND = 1_000_000_000;

/** What a member pays: 10% off the list price, rounded half up. */
export const memberPriceVnd = (listPriceVnd: number): number =>
  listPriceVnd - Math.floor((2 * listPriceVnd * 10 + 100) / 200);

export interface IReferencePrices {
  /** S: what the shop sells the product for. */
  readonly sellingPriceVnd: number | null;
  /** S of a used unit of it; `null` until staff enter one. */
  readonly preownedPriceVnd: number | null;
}

/** The S that prices a unit in this condition; `null` when nobody entered it. */
export const referencePriceVnd = (
  { sellingPriceVnd, preownedPriceVnd }: IReferencePrices,
  condition: ItemType,
): number | null => (condition === 'new' ? sellingPriceVnd : preownedPriceVnd);

export interface ICatalogPrices {
  readonly sellingPriceVnd: number;
  readonly listPriceVnd: number;
  readonly buybackPriceVnd: number;
}

/** Every price of a new product follows from S; its member price is exactly S. */
export const catalogPrices = (sellingPriceVnd: number | null): ICatalogPrices => {
  if (sellingPriceVnd === null || sellingPriceVnd < 1 || sellingPriceVnd > MAX_SELLING_PRICE_VND)
    throw new InvalidRequestError('The selling price S must be between 1 and 1,000,000,000 VND.');
  return {
    sellingPriceVnd,
    listPriceVnd: Math.floor((2 * sellingPriceVnd * 10 + 9) / 18),
    buybackPriceVnd: buybackPriceVnd(sellingPriceVnd),
  };
};
