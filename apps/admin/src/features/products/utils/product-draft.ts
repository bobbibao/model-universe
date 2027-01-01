import type { operations } from '@mu/api-client';
import { SHOP_TIME_ZONE } from '@mu/ui';
import type { ItemType } from '../../conditions/utils/condition-tree';
import type { InventoryStatus, ModelKind, Product } from './product';

type AddRequest = operations['AdminProductController_add_v1']['requestBody']['content']['application/json'];

/** What the form asks for; a number still being typed is text. */
export interface IProductDraft {
  readonly name: string;
  readonly brandName: string;
  readonly modelCode: string;
  readonly modelKind: ModelKind | '';
  readonly scale: string;
  readonly categoryId: string;
  readonly supplierId: string;
  readonly itemType: ItemType;
  readonly conditionNodeIds: readonly number[];
  readonly conditionPercent: string;
  readonly conditionNote: string;
  readonly sellingPriceVnd: number | null;
  readonly sku: string;
  readonly receivedOn: string;
  readonly lengthCm: string;
  readonly widthCm: string;
  readonly heightCm: string;
  readonly weightGram: string;
  readonly isFragile: boolean;
  readonly isTurnable: boolean;
  readonly descriptionVi: string;
  readonly descriptionEn: string;
  readonly description: string;
  readonly inventoryStatus: InventoryStatus;
  readonly isServiceReference: boolean;
  readonly isFeatured: boolean;
  readonly isArchived: boolean;
}

/** A new product goes on sale unless the admin says otherwise; what staff add always waits. */
export const EMPTY_DRAFT: IProductDraft = {
  name: '',
  brandName: '',
  modelCode: '',
  modelKind: '',
  scale: '',
  categoryId: '',
  supplierId: '',
  itemType: 'new',
  conditionNodeIds: [],
  conditionPercent: '',
  conditionNote: '',
  sellingPriceVnd: null,
  sku: '',
  receivedOn: '',
  lengthCm: '',
  widthCm: '',
  heightCm: '',
  weightGram: '',
  isFragile: true,
  isTurnable: false,
  descriptionVi: '',
  descriptionEn: '',
  description: '',
  inventoryStatus: 'available',
  isServiceReference: true,
  isFeatured: false,
  isArchived: false,
};

const numberText = (value: number | null | undefined): string => (value ? String(value) : '');

/** YYYY-MM-DD at the shop, as a date field wants it. */
const shopDay = (instant: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: SHOP_TIME_ZONE }).format(new Date(instant));

const startOfShopDay = (day: string): string => new Date(`${day}T00:00:00+07:00`).toISOString();

export const draftOf = (product: Product): IProductDraft => {
  const { packaging } = product;
  return {
    name: product.name,
    brandName: product.brandName,
    modelCode: product.modelCode ?? '',
    modelKind: product.modelKind ?? '',
    scale: product.scale ?? '',
    categoryId: numberText(product.categoryId),
    supplierId: numberText(product.supplierId),
    itemType: product.itemType,
    conditionNodeIds: product.conditionNodeIds,
    conditionPercent: numberText(product.conditionPercent),
    conditionNote: product.conditionNote ?? '',
    sellingPriceVnd: product.sellingPriceVnd,
    sku: product.sku,
    receivedOn: shopDay(product.receivedAt),
    lengthCm: numberText(packaging?.lengthCm),
    widthCm: numberText(packaging?.widthCm),
    heightCm: numberText(packaging?.heightCm),
    weightGram: numberText(packaging?.weightGram),
    isFragile: packaging?.fragile ?? true,
    isTurnable: packaging?.orientation === 'any',
    descriptionVi: product.descriptionVi ?? '',
    descriptionEn: product.descriptionEn ?? '',
    description: product.description ?? '',
    inventoryStatus: product.inventoryStatus,
    isServiceReference: product.isServiceReference,
    isFeatured: product.isFeatured,
    isArchived: product.isArchived,
  };
};

const BOX_KEYS = ['lengthCm', 'widthCm', 'heightCm', 'weightGram'] as const;
const MAX_SIDE_CM = 200;
const MAX_WEIGHT_GRAM = 50_000;

export const hasBox = (draft: IProductDraft): boolean => BOX_KEYS.some((key) => draft[key].trim() !== '');

const isWholeWithin = (text: string, max: number): boolean =>
  /^\d{1,6}$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= max;

export type DraftErrors = Partial<Record<keyof IProductDraft, string>>;

/** What is missing or cannot be right; the server checks everything again. */
export const errorsOf = (draft: IProductDraft): DraftErrors => ({
  ...(!draft.name.trim() && { name: 'Vui lòng nhập tên sản phẩm.' }),
  ...(!draft.brandName.trim() && { brandName: 'Vui lòng nhập thương hiệu.' }),
  ...(!draft.sku.trim() && { sku: 'Vui lòng nhập SKU.' }),
  ...(!draft.sellingPriceVnd && { sellingPriceVnd: 'Vui lòng nhập giá bán thực.' }),
  ...(draft.itemType === 'preowned' &&
    draft.conditionPercent.trim() &&
    !isWholeWithin(draft.conditionPercent, 100) && { conditionPercent: 'Nhập số nguyên từ 1 đến 100.' }),
  ...(hasBox(draft) &&
    Object.fromEntries(
      BOX_KEYS.flatMap((key) => {
        const max = key === 'weightGram' ? MAX_WEIGHT_GRAM : MAX_SIDE_CM;
        return isWholeWithin(draft[key], max)
          ? []
          : [[key, `Nhập số nguyên từ 1 đến ${max.toLocaleString('vi-VN')}, hoặc để trống cả bốn ô.`]];
      }),
    )),
});

/** An older product may stay unsorted; a new one says what it is. */
export const errorsOfNew = (draft: IProductDraft): DraftErrors => ({
  ...errorsOf(draft),
  ...(!draft.modelKind && { modelKind: 'Vui lòng chọn Metal Build hay kit lắp ráp.' }),
});

const textOrNull = (text: string): string | null => text.trim() || null;
const idOrNull = (id: string): number | null => (id === '' ? null : Number(id));

const packagingOf = (draft: IProductDraft): Exclude<AddRequest['packaging'], undefined> =>
  hasBox(draft)
    ? {
        lengthCm: Number(draft.lengthCm),
        widthCm: Number(draft.widthCm),
        heightCm: Number(draft.heightCm),
        weightGram: Number(draft.weightGram),
        fragile: draft.isFragile,
        orientation: draft.isTurnable ? 'any' : 'flat',
      }
    : null;

/** The body of the request, without the pictures. */
export const bodyOfDraft = (draft: IProductDraft) =>
  ({
    name: draft.name.trim(),
    brandName: draft.brandName.trim(),
    modelCode: textOrNull(draft.modelCode),
    modelKind: draft.modelKind || null,
    scale: textOrNull(draft.scale),
    categoryId: idOrNull(draft.categoryId),
    supplierId: idOrNull(draft.supplierId),
    itemType: draft.itemType,
    conditionNodeIds: [...draft.conditionNodeIds],
    conditionPercent:
      draft.itemType === 'preowned' && draft.conditionPercent.trim() ? Number(draft.conditionPercent) : null,
    conditionNote: textOrNull(draft.conditionNote),
    sellingPriceVnd: draft.sellingPriceVnd ?? 0,
    sku: draft.sku.trim(),
    ...(draft.receivedOn && { receivedAt: startOfShopDay(draft.receivedOn) }),
    packaging: packagingOf(draft),
    descriptionVi: textOrNull(draft.descriptionVi),
    descriptionEn: textOrNull(draft.descriptionEn),
    description: textOrNull(draft.description),
    inventoryStatus: draft.inventoryStatus,
    isServiceReference: draft.isServiceReference,
    isFeatured: draft.isFeatured,
    isArchived: draft.isArchived,
  }) satisfies Partial<AddRequest>;

/** Only what differs, so that a change somebody else made meanwhile to another field stays. */
export const changedFields = <TBody extends object>(before: TBody, after: TBody): Partial<TBody> => {
  const earlier = new Map<string, unknown>(Object.entries(before));
  return Object.fromEntries(
    Object.entries(after).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(earlier.get(key))),
  ) as Partial<TBody>;
};
