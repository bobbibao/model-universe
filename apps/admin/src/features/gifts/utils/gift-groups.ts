import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { type Category, loadCategories } from '../../categories/utils/categories';
import type { Gift } from './gift';

export type GiftGroups = Pick<Gift, 'itemTypes' | 'modelKinds' | 'brandNames' | 'categoryIds'>;

export const NO_GROUPS: GiftGroups = { itemTypes: [], modelKinds: [], brandNames: [], categoryIds: [] };

export const groupsOf = ({ itemTypes, modelKinds, brandNames, categoryIds }: GiftGroups): GiftGroups => ({
  itemTypes,
  modelKinds,
  brandNames,
  categoryIds,
});

export const GIFT_ITEM_TYPES = [
  { value: 'new', label: 'Hàng mới' },
  { value: 'preowned', label: 'Hàng 2hand' },
] as const;
export const GIFT_MODEL_KINDS = [
  { value: 'metal_build', label: 'Metal Build (lắp sẵn)' },
  { value: 'kit', label: 'Kit lắp ráp' },
] as const;

export interface IGiftChoices {
  readonly brandNames: readonly string[];
  readonly categories: readonly Pick<Category, 'id' | 'name'>[];
}

export const loadGiftChoices = async (): Promise<IGiftChoices> => {
  const [{ brandNames }, categories] = await Promise.all([
    shopApi.GET('/api/v1/products/filters').then(bodyOf),
    loadCategories(),
  ]);
  return { brandNames, categories };
};

export const hasGroups = (groups: GiftGroups): boolean => Object.values(groups).some(({ length }) => length > 0);

/** The same whatever order they were chosen in. */
export const isSameGroups = (one: GiftGroups, other: GiftGroups): boolean =>
  (Object.keys(one) as (keyof GiftGroups)[]).every((key) => {
    const known = new Set<string | number>(other[key]);
    return one[key].length === known.size && one[key].every((value) => known.has(value));
  });

const labelsOf = (
  choices: readonly { readonly value: string; readonly label: string }[],
  chosen: readonly string[],
): string =>
  choices
    .filter(({ value }) => chosen.includes(value))
    .map(({ label }) => label)
    .join(' hoặc ');

/** `Hàng 2hand hãng Bandai hoặc Motor Nuclear` */
export const groupsText = ({ itemTypes, modelKinds, brandNames, categoryIds }: GiftGroups): string =>
  [
    labelsOf(GIFT_ITEM_TYPES, itemTypes),
    labelsOf(GIFT_MODEL_KINDS, modelKinds),
    brandNames.length > 0 ? `hãng ${brandNames.join(' hoặc ')}` : '',
    categoryIds.length > 0 ? `${categoryIds.length} danh mục` : '',
  ]
    .filter(Boolean)
    .join(', ');
