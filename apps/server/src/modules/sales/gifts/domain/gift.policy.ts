import type { IGivenGift } from '#common/domain/given-gift.js';

/** What an admin decides about a gift. */
export interface IGiftTerms {
  readonly name: string;
  readonly imageUrl: string | null;
  /** The goods of the order cost at least this much; 0 for every order. */
  readonly minOrderVnd: number;
  /** Comes only with one of these products; empty for any product of the shop. */
  readonly productIds: readonly number[];
  /** One for each unit of these products instead of one for the order. */
  readonly isPerItem: boolean;
  readonly isActive: boolean;
}

export interface IGift extends IGiftTerms {
  readonly id: number;
  readonly stock: number;
  /** In orders and open checkouts; what a cancelled one gives back is taken off. */
  readonly givenCount: number;
}

export interface IGiftedLine {
  readonly productId: number;
  readonly quantity: number;
  readonly lineTotalVnd: number;
}

const comesWith = ({ productIds }: Pick<IGift, 'productIds'>, productId: number): boolean =>
  productIds.length === 0 || productIds.includes(productId);

const isAvailable = ({ isActive, stock }: Pick<IGift, 'isActive' | 'stock'>): boolean => isActive && stock > 0;

/** The gifts for a product, whatever else is in the order. */
export const giftsOfProduct = (gifts: readonly IGift[], productId: number): IGift[] =>
  gifts.filter((gift) => isAvailable(gift) && comesWith(gift, productId));

/** What comes with these goods now, each gift as often as it is still there. `lines` are goods of the shop itself. */
export const giftsFor = (gifts: readonly IGift[], lines: readonly IGiftedLine[]): IGivenGift[] => {
  const goodsVnd = lines.reduce((sum, { lineTotalVnd }) => sum + lineTotalVnd, 0);
  return gifts.flatMap((gift) => {
    const units = lines
      .filter(({ productId }) => comesWith(gift, productId))
      .reduce((sum, { quantity }) => sum + quantity, 0);
    if (!isAvailable(gift) || units === 0 || goodsVnd < gift.minOrderVnd) return [];
    const { id: giftId, name, imageUrl, stock, isPerItem } = gift;
    return { giftId, name, imageUrl, quantity: Math.min(stock, isPerItem ? units : 1) };
  });
};
