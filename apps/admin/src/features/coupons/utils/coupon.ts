import type { operations } from '@mu/api-client';
import type { StatusKey } from '@mu/ui';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type CouponPage = operations['AdminCouponsController_list_v1']['responses'][200]['content']['application/json'];
export type CouponRow = CouponPage['items'][number];
export type CouponTerms = operations['AdminCouponsController_add_v1']['requestBody']['content']['application/json'];

/** What members hold is a promise of the shop, so nobody edits it. */
export const isEditable = ({ source }: Pick<CouponRow, 'source'>): boolean =>
  source !== 'loyalty' && source !== 'member';

export const couponState = (coupon: CouponRow, now: Date): { readonly label: string; readonly look: StatusKey } => {
  if (coupon.usedAt) return { label: 'Đã dùng', look: 'settled' };
  if (!coupon.isActive) return { label: 'Tạm dừng', look: 'paused' };
  if (new Date(coupon.expiresAt) < now) return { label: 'Hết hạn', look: 'cancelled' };
  if (new Date(coupon.startsAt) > now) return { label: 'Sắp diễn ra', look: 'info' };
  if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit)
    return { label: 'Hết lượt', look: 'warning' };
  return { label: 'Đang áp dụng', look: 'active' };
};

export const saveCoupon = async (id: number | undefined, body: CouponTerms): Promise<void> => {
  bodyOf(
    id === undefined
      ? await shopApi.POST('/api/v1/admin/coupons', { body })
      : await shopApi.PUT('/api/v1/admin/coupons/{couponId}', { params: { path: { couponId: id } }, body }),
  );
};

export const removeCoupon = async (couponId: number): Promise<void> => {
  assertDone(await shopApi.DELETE('/api/v1/admin/coupons/{couponId}', { params: { path: { couponId } } }));
};
