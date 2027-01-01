import { createHash } from 'node:crypto';
import type { IProductProps } from './product.entity.js';

/** What the page of a product says. A sale changes none of it, and neither does a price. */
const CONTENT_FIELDS = [
  'name',
  'brandName',
  'modelCode',
  'scale',
  'categoryId',
  'description',
  'descriptionVi',
  'descriptionEn',
  'itemType',
  'conditionNodeIds',
  'assemblyState',
  'boxCondition',
  'conditionNote',
  'conditionPercent',
  'includedAccessories',
  'missingAccessories',
  'defects',
  'imageUrl',
  'images',
] as const satisfies readonly (keyof IProductProps)[];
export type IProductContent = Pick<IProductProps, (typeof CONTENT_FIELDS)[number]>;

/** The same content always has the same version, whoever wrote it and however often it changed in between. */
export const contentVersionOf = (product: IProductContent): string =>
  createHash('sha256')
    .update(JSON.stringify(CONTENT_FIELDS.map((field) => product[field])))
    .digest('hex')
    .slice(0, 16);

/** The fields that differ, before and after. */
export const contentChanges = (
  before: IProductContent,
  after: IProductContent,
): { readonly before: Partial<IProductContent>; readonly after: Partial<IProductContent> } => {
  const changed = CONTENT_FIELDS.filter((field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]));
  const pick = (product: IProductContent) => Object.fromEntries(changed.map((field) => [field, product[field]]));
  return { before: pick(before), after: pick(after) };
};
