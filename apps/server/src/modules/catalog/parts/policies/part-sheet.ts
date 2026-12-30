import { ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import type { StockSource } from '../../inventory/index.js';
import type { IPartSale } from './part-price.policy.js';
import type { PartStatus } from './part-status.policy.js';

export const COMPATIBILITY_STATUSES = ['confirmed', 'unconfirmed', 'conditional'] as const;
export type CompatibilityStatus = (typeof COMPATIBILITY_STATUSES)[number];
/** Customers never see a model nobody checked. */
export const SHOWN_COMPATIBILITY = ['confirmed', 'conditional'] as const satisfies readonly CompatibilityStatus[];

export const DEFECT_SEVERITIES = ['light', 'medium', 'heavy'] as const;

export interface ICompatibility {
  readonly modelId: number;
  readonly status: CompatibilityStatus;
  /** What the condition is, or anything else about this model. */
  readonly note: string | null;
}

export interface IPartDefect {
  readonly place: string;
  readonly severity: (typeof DEFECT_SEVERITIES)[number];
  readonly effect: string;
}

export interface IPartPackaging {
  readonly lengthCm: number;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly weightGram: number;
  readonly fragile: boolean;
  readonly orientation: 'any' | 'flat';
}

/** Everything people write about a part. Its stock and its cost come with receipts. */
export interface IPartSheet {
  readonly sku: string;
  readonly name: string;
  readonly status: PartStatus;
  readonly categoryId: number;
  /** Besides the main one. */
  readonly extraCategoryIds: readonly number[];
  readonly compatibility: readonly ICompatibility[];
  readonly compatibilityNote: string | null;
  readonly conditionId: number;
  readonly defect: IPartDefect | null;
  readonly source: StockSource;
  readonly sourceNote: string | null;
  readonly warehouseLocation: string | null;
  readonly dimensions: string | null;
  readonly joint: string | null;
  readonly packaging: IPartPackaging | null;
  readonly description: string | null;
  /** Empty for a draft without a photo. */
  readonly imageUrl: string;
  readonly images: readonly string[];
  readonly listPriceVnd: number;
  readonly sale: IPartSale | null;
}
export type SheetField = keyof IPartSheet;

const FIELDS = [
  ...['sku', 'name', 'status', 'categoryId', 'extraCategoryIds', 'compatibility', 'compatibilityNote'],
  ...['conditionId', 'defect', 'source', 'sourceNote', 'warehouseLocation', 'dimensions', 'joint', 'packaging'],
  ...['description', 'imageUrl', 'images', 'listPriceVnd', 'sale'],
] as readonly SheetField[];

/** Prices, sales, what is on sale and what a part is called in the books belong to admins, drafts included. */
const FOR_ADMINS: ReadonlySet<SheetField> = new Set<SheetField>(['listPriceVnd', 'sale', 'sku', 'status']);
/** What whoever prepares parts may still change once one was on sale. */
const ALWAYS_OPEN: ReadonlySet<SheetField> = new Set<SheetField>([
  ...(['compatibility', 'compatibilityNote', 'description', 'imageUrl', 'images'] as const),
]);
/** Of the people of the warehouse. */
const FOR_WAREHOUSE: ReadonlySet<SheetField> = new Set<SheetField>(['warehouseLocation']);

export interface IPartRights {
  /** An admin, who may change everything. */
  readonly isManager: boolean;
  /** Receives and issues units. */
  readonly isWarehouse: boolean;
}

/** The database gives the keys of an object back in another order. */
const sameOrder = (_key: string, value: unknown): unknown =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
    : value;

/** The fields that differ. */
export const changedFields = (before: IPartSheet, after: IPartSheet): SheetField[] =>
  FIELDS.filter((field) => JSON.stringify(before[field], sameOrder) !== JSON.stringify(after[field], sameOrder));

export const assertMayChange = (fields: readonly SheetField[], isDraft: boolean, rights: IPartRights): void => {
  if (rights.isManager) return;
  const isOpen = (field: SheetField): boolean => {
    if (FOR_ADMINS.has(field)) return false;
    if (FOR_WAREHOUSE.has(field)) return rights.isWarehouse;
    return isDraft || ALWAYS_OPEN.has(field);
  };
  const refused = fields.filter((field) => !isOpen(field));
  if (refused.length)
    throw new ForbiddenError(`Ask an admin to change this: ${refused.join(', ')}.`, { reason: 'PART_FIELD_RESERVED' });
};

/** What no form can check alone. */
export const assertConsistent = ({ categoryId, extraCategoryIds, compatibility }: IPartSheet): void => {
  if (new Set([categoryId, ...extraCategoryIds]).size !== extraCategoryIds.length + 1)
    throw new InvalidRequestError('Name each category once.', { reason: 'PART_CATEGORY_TWICE' });
  if (new Set(compatibility.map(({ modelId }) => modelId)).size !== compatibility.length)
    throw new InvalidRequestError('Name each model once.', { reason: 'PART_MODEL_TWICE' });
  if (compatibility.some(({ status, note }) => status === 'conditional' && !note))
    throw new InvalidRequestError('Say on which condition the part fits the model.', {
      reason: 'PART_CONDITION_UNSAID',
    });
};
