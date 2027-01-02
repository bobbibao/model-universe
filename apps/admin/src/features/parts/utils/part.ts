import type { operations } from '@mu/api-client';
import type { StatusKey } from '@mu/ui';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type Answer<TOperation extends keyof operations, TStatus extends 200 | 201 = 200> = operations[TOperation] extends {
  readonly responses: Record<TStatus, { readonly content: { readonly 'application/json': infer TBody } }>;
}
  ? TBody
  : never;

export type Part = Answer<'AdminPartsController_get_v1'>;
export type PartRow = Answer<'AdminPartsController_list_v1'>['items'][number];
export type PartCategory = Answer<'AdminPartCategoriesController_list_v1'>[number];
export type PartModel = Answer<'AdminPartModelsController_list_v1'>['items'][number];
/** A model of the shop's own products; `modelId` when it is a compatible model already. */
export type ShopModel = Answer<'AdminPartModelsController_listOfShop_v1'>[number];
export type PartCondition = Answer<'AdminPartConditionsController_list_v1'>[number];
export type PartHistory = Answer<'AdminPartsController_listHistory_v1'>['items'][number];
export type PartMovement = Answer<'AdminPartStockController_listMovements_v1'>['items'][number];
export type PartStatus = Part['status'];
export type ShownStatus = Part['shownStatus'];
export type CompatibilityStatus = Part['compatibility'][number]['status'];
export type DefectSeverity = NonNullable<Part['defect']>['severity'];

export const STATUSES: Readonly<Record<ShownStatus, { readonly label: string; readonly tone: StatusKey }>> = {
  draft: { label: 'Bản nháp', tone: 'draft' },
  selling: { label: 'Đang bán', tone: 'active' },
  sold_out: { label: 'Hết hàng', tone: 'warning' },
  hidden: { label: 'Đang ẩn', tone: 'paused' },
  discontinued: { label: 'Ngừng kinh doanh', tone: 'danger' },
};
export const COMPATIBILITY: Readonly<Record<CompatibilityStatus, string>> = {
  confirmed: 'Đã xác nhận',
  conditional: 'Tương thích có điều kiện',
  unconfirmed: 'Chưa xác nhận (khách không thấy)',
};
export const SEVERITIES: Readonly<Record<DefectSeverity, string>> = {
  light: 'Nhẹ',
  medium: 'Trung bình',
  heavy: 'Nặng',
};

export const optionsOf = <TValue extends string>(labels: Readonly<Record<TValue, string>>) =>
  (Object.entries(labels) as [TValue, string][]).map(([value, label]) => ({ value, label }));

export const partPath = (id: number): string => `/parts/${id}`;

export const loadPartCategories = async (): Promise<readonly PartCategory[]> =>
  bodyOf(await shopApi.GET('/api/v1/admin/part-categories'));
export const loadPartConditions = async (): Promise<readonly PartCondition[]> =>
  bodyOf(await shopApi.GET('/api/v1/admin/part-conditions'));

/** How deep a category lies, 0 at the top. */
export const depthOf = (categories: readonly PartCategory[], { parentId }: PartCategory): number => {
  const parent = categories.find(({ id }) => id === parentId);
  return parent ? depthOf(categories, parent) + 1 : 0;
};

/** "Vũ khí mô hình › Kiếm" */
export const pathNameOf = (categories: readonly PartCategory[], id: number): string => {
  const category = categories.find((known) => known.id === id);
  if (!category) return '';
  return category.parentId === null ? category.name : `${pathNameOf(categories, category.parentId)} › ${category.name}`;
};

/** Every category with its whole name, hidden ones only when `keptIds` already has them. */
export const categoryOptions = (categories: readonly PartCategory[], keptIds: readonly number[] = []) =>
  categories
    .filter(({ id, isActive }) => isActive || keptIds.includes(id))
    .map(({ id }) => ({ value: String(id), label: pathNameOf(categories, id) }));

export const conditionOptions = (conditions: readonly PartCondition[], keptId?: number) =>
  conditions
    .filter(({ id, isActive }) => isActive || id === keptId)
    .map(({ id, name }) => ({ value: String(id), label: name }));
