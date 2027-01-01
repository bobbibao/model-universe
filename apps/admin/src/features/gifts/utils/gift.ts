import type { operations } from '@mu/api-client';
import { formatVnd } from '@mu/ui';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { type GiftGroups, groupsOf, groupsText, hasGroups } from './gift-groups';

type ResponseJson<TName extends keyof operations, TStatus extends number> = operations[TName] extends {
  responses: Record<TStatus, { content: { 'application/json': infer TBody } }>;
}
  ? TBody
  : never;

type RequestJson<TName extends keyof operations> = operations[TName] extends {
  requestBody: { content: { 'application/json': infer TBody } };
}
  ? TBody
  : never;

export type Gift = ResponseJson<'AdminGiftsController_list_v1', 200>[number];
export type GiftProduct = Gift['products'][number];
export type AddGiftRequest = RequestJson<'AdminGiftsController_add_v1'>;
export type UpdateGiftRequest = RequestJson<'AdminGiftsController_change_v1'>;
export type ChangeGiftStockRequest = RequestJson<'AdminGiftsController_changeStock_v1'>;

export const GIFT_NAME_MAX = 80;
export const GIFT_STOCK_MAX = 100_000;
export const GIFT_MIN_ORDER_MAX_VND = 2_147_483_647;
export const GIFT_PRODUCT_MAX = 500;

export const parseGiftQuantity = (text: string): number | undefined => {
  const value = text.trim();
  if (!/^\d{1,6}$/.test(value)) return undefined;
  const quantity = Number(value);
  return quantity <= GIFT_STOCK_MAX ? quantity : undefined;
};

const GIFT_REASON_MESSAGES: Readonly<Record<string, string>> = {
  GIFT_STOCK_TOO_LOW: 'Không đủ quà trong kho để trừ số này. Hãy kiểm tra lại số lượng.',
  GIFT_PRODUCT_INVALID: 'Chỉ chọn sản phẩm còn được bán và thuộc cửa hàng. Hãy xem lại các sản phẩm đã chọn.',
};

export const giftProblemOf = (problem: string | undefined, reason: string | undefined): string | undefined =>
  (reason !== undefined ? GIFT_REASON_MESSAGES[reason] : undefined) ?? problem;

export const describeGiftCondition = ({
  minOrderVnd,
  productIds,
  isPerItem,
  ...groups
}: Pick<Gift, 'minOrderVnd' | 'productIds' | 'isPerItem'> & GiftGroups): string => {
  const hasMinOrder = minOrderVnd > 0;
  const goods = [
    hasGroups(groupsOf(groups)) ? groupsText(groups) : '',
    productIds.length > 0 ? `${productIds.length} sản phẩm` : '',
  ]
    .filter(Boolean)
    .join(' hoặc ');
  let base: string;
  if (hasMinOrder && goods !== '') {
    base = `Đơn từ ${formatVnd(minOrderVnd)} và kèm ${goods}`;
  } else if (hasMinOrder) {
    base = `Đơn từ ${formatVnd(minOrderVnd)}`;
  } else if (goods !== '') {
    base = `Kèm ${goods}`;
  } else {
    base = 'Mọi đơn hàng';
  }
  return isPerItem ? `${base}, mỗi chiếc một quà` : base;
};

export const giftStatusOf = ({
  isActive,
  stock,
}: Pick<Gift, 'isActive' | 'stock'>): { readonly status: 'active' | 'paused' | 'warning'; readonly label: string } => {
  if (!isActive) return { status: 'paused', label: 'Đã tắt' };
  if (stock <= 0) return { status: 'warning', label: 'Hết quà' };
  return { status: 'active', label: 'Đang tặng' };
};

export const listGifts = async (): Promise<readonly Gift[]> => bodyOf(await shopApi.GET('/api/v1/admin/gifts'));

export const addGift = async (
  body: AddGiftRequest,
  headers: { readonly 'idempotency-key': string },
): Promise<ResponseJson<'AdminGiftsController_add_v1', 201>> =>
  bodyOf(await shopApi.POST('/api/v1/admin/gifts', { body, headers }));

export const updateGift = async (
  giftId: number,
  body: UpdateGiftRequest,
): Promise<ResponseJson<'AdminGiftsController_change_v1', 200>> =>
  bodyOf(await shopApi.PUT('/api/v1/admin/gifts/{giftId}', { params: { path: { giftId } }, body }));

export const removeGift = async (giftId: number): Promise<void> => {
  assertDone(await shopApi.DELETE('/api/v1/admin/gifts/{giftId}', { params: { path: { giftId } } }));
};

export const changeGiftStock = async (
  giftId: number,
  body: ChangeGiftStockRequest,
  headers: { readonly 'idempotency-key': string },
): Promise<ResponseJson<'AdminGiftsController_changeStock_v1', 200>> =>
  bodyOf(await shopApi.POST('/api/v1/admin/gifts/{giftId}/stock', { params: { path: { giftId } }, body, headers }));
