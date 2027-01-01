import type { ICouponRecord } from './coupon-terms.policy.js';

/** The code every customer always has, for any number of orders. Its terms follow the template of the shop. */
export interface IMemberCode extends Pick<
  ICouponRecord,
  | 'title'
  | 'description'
  | 'discountPercent'
  | 'maxDiscountVnd'
  | 'minOrderVnd'
  | 'cartType'
  | 'eligibleSkus'
  | 'excludedSkus'
  | 'isProfitGuarded'
  | 'expiresAt'
> {
  readonly templateId: number;
}

export const memberCodeOf = (userId: number): string => `MEMBER-${userId}`;

export const memberCodeTerms = (template: ICouponRecord): IMemberCode => ({
  templateId: template.id,
  title: 'Ưu đãi thành viên',
  description: 'Mã dành cho mọi thành viên, tự có sẵn trong ví và dùng được cho mọi đơn hàng, không giới hạn số lần.',
  discountPercent: template.discountPercent,
  maxDiscountVnd: template.maxDiscountVnd,
  minOrderVnd: template.minOrderVnd,
  cartType: template.cartType,
  eligibleSkus: template.eligibleSkus,
  excludedSkus: template.excludedSkus,
  isProfitGuarded: template.isProfitGuarded,
  expiresAt: template.expiresAt,
});
