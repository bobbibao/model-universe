import type { ItemType } from '../condition-cases/condition-case.policy.js';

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
