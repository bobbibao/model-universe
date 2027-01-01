import type { IGivenGift } from '#common/domain/given-gift.js';

/** Which goods of the shop a gift comes with. Nothing chosen: any of them. */
interface IGiftCondition {
  /** Named one by one, also beside a group. */
  readonly productIds: readonly number[];
  /** Groups of models: what the shop adds later belongs to them too. Of each kind that was chosen one has to fit. */
  readonly itemTypes: readonly ('new' | 'preowned')[];
  readonly modelKinds: readonly ('kit' | 'metal_build')[];
  readonly brandNames: readonly string[];
  readonly categoryIds: readonly number[];
}

/** What an admin decides about a gift. */
export interface IGiftTerms extends IGiftCondition {
  readonly name: string;
  readonly imageUrl: string | null;
  /** The goods of the order cost at least this much; 0 for every order. */
  readonly minOrderVnd: number;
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

/** What a condition has to know of a product. */
export interface IGiftGoods {
  readonly id: number;
  readonly kind: 'model' | 'part';
  readonly itemType: 'new' | 'preowned';
  readonly modelKind: 'kit' | 'metal_build' | null;
  readonly brandName: string;
  readonly categoryId: number | null;
}

export interface IGiftedLine {
  readonly item: IGiftGoods;
  readonly quantity: number;
  readonly lineTotalVnd: number;
}

const plain = (text: string): string => text.trim().toLocaleLowerCase('vi');

/** A loose part is in no group. */
const isInGroups = (
  { itemTypes, modelKinds, brandNames, categoryIds }: IGiftCondition,
  { kind, itemType, modelKind, brandName, categoryId }: IGiftGoods,
): boolean =>
  kind === 'model' &&
  (itemTypes.length === 0 || itemTypes.includes(itemType)) &&
  (modelKinds.length === 0 || (modelKind !== null && modelKinds.includes(modelKind))) &&
  (brandNames.length === 0 || brandNames.some((name) => plain(name) === plain(brandName))) &&
  (categoryIds.length === 0 || (categoryId !== null && categoryIds.includes(categoryId)));

const comesWith = (condition: IGiftCondition, goods: IGiftGoods): boolean => {
  const { productIds, itemTypes, modelKinds, brandNames, categoryIds } = condition;
  const hasGroups = [itemTypes, modelKinds, brandNames, categoryIds].some((group) => group.length > 0);
  if (!hasGroups && productIds.length === 0) return true;
  return productIds.includes(goods.id) || (hasGroups && isInGroups(condition, goods));
};

const isAvailable = ({ isActive, stock }: Pick<IGift, 'isActive' | 'stock'>): boolean => isActive && stock > 0;

/** The gifts for a product, whatever else is in the order. */
export const giftsOfProduct = (gifts: readonly IGift[], goods: IGiftGoods): IGift[] =>
  gifts.filter((gift) => isAvailable(gift) && comesWith(gift, goods));

/** What comes with these goods now, each gift as often as it is still there. `lines` are goods of the shop itself. */
export const giftsFor = (gifts: readonly IGift[], lines: readonly IGiftedLine[]): IGivenGift[] => {
  const goodsVnd = lines.reduce((sum, { lineTotalVnd }) => sum + lineTotalVnd, 0);
  return gifts.flatMap((gift) => {
    const units = lines.filter(({ item }) => comesWith(gift, item)).reduce((sum, { quantity }) => sum + quantity, 0);
    if (!isAvailable(gift) || units === 0 || goodsVnd < gift.minOrderVnd) return [];
    const { id: giftId, name, imageUrl, stock, isPerItem } = gift;
    return { giftId, name, imageUrl, quantity: Math.min(stock, isPerItem ? units : 1) };
  });
};
