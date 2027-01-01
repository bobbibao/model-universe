import { MEMBER_TIERS } from '@mu/domain';
import { z } from 'zod';
import { pageQueryFields, vndSchema } from '#platform/http/request.schema.js';
import { COUPON_SORTS } from '../../../application/coupons/coupon-catalog.interface.js';
import { dateTextSchema } from '../reward.dto.js';

const isoTime = z.iso.datetime();
const tier = z.enum(MEMBER_TIERS.map(({ name }) => name));
const cartType = z.enum(['any', 'single', 'basket']);
const benefitType = z.enum(['discount', 'freeship']);
const count = z.int().min(1).max(2_147_483_647);
const skus = z
  .array(z.string().trim().min(1).max(255).toUpperCase())
  .max(500)
  .nullable()
  .default(null)
  .transform((list) => (list?.length ? [...new Set(list)] : null));

export const couponTermsSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,30}$/, 'Use 3 to 30 letters, numbers, "-" or "_".'),
  title: z.string().trim().min(1).max(255),
  description: z
    .string()
    .trim()
    .max(5000)
    .nullable()
    .default(null)
    .transform((text) => (text === '' ? null : text)),
  kind: z.enum(['standard', 'member_template']).default('standard'),
  benefitType: benefitType.default('discount'),
  /** Of a discount. */
  discountPercent: z.int().min(0).max(100).default(0),
  maxDiscountVnd: vndSchema.nullable().default(null),
  /** Of free shipping. */
  maxShippingVnd: z.int().min(1).max(500_000).nullable().default(null),
  minOrderVnd: z.int().min(0).max(2_147_483_647).default(0),
  cartType: cartType.default('any'),
  eligibleSkus: skus,
  excludedSkus: skus,
  minTier: tier.nullable().default(null),
  usageLimit: count.nullable().default(null),
  budgetVnd: vndSchema.nullable().default(null),
  isClaimRequired: z.boolean().default(false),
  claimLimit: count.nullable().default(null),
  isPublic: z.boolean().default(false),
  isProfitGuarded: z.boolean().default(false),
  isActive: z.boolean().default(true),
  startsAt: dateTextSchema,
  expiresAt: dateTextSchema,
});
export type CouponTermsDto = z.output<typeof couponTermsSchema>;

export const listCouponsSchema = z.object({
  ...pageQueryFields,
  search: z.string().max(100).default(''),
  status: z.enum(['active', 'expired', 'inactive']).nullable().default(null),
  benefitType: z.enum(['discount', 'freeship']).nullable().default(null),
  /** Only the codes for everybody, or only those of one member. */
  isForEverybody: z.stringbool().nullable().default(null),
  sort: z.enum(COUPON_SORTS).default('id'),
  direction: z.enum(['asc', 'desc']).default('desc'),
});
export type ListCouponsDto = z.output<typeof listCouponsSchema>;

export const couponResponseSchema = z.object({
  id: z.int(),
  code: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  kind: z.enum(['standard', 'member', 'member_template']),
  source: z.string(),
  ownerUserId: z.int().nullable(),
  isActive: z.boolean(),
  startsAt: isoTime,
  expiresAt: isoTime,
  benefitType,
  discountPercent: z.int(),
  fixedAmountVnd: z.int(),
  maxDiscountVnd: z.int().nullable(),
  maxShippingVnd: z.int().nullable(),
  minOrderVnd: z.int(),
  cartType,
  eligibleSkus: z.array(z.string()).nullable(),
  excludedSkus: z.array(z.string()).nullable(),
  minTier: tier.nullable(),
  isClaimRequired: z.boolean(),
  claimLimit: z.int().nullable(),
  claimedCount: z.int(),
  isPublic: z.boolean(),
  isProfitGuarded: z.boolean(),
  usageLimit: z.int().nullable(),
  usageCount: z.int(),
  budgetVnd: z.int().nullable(),
  budgetUsedVnd: z.int(),
  usedAt: isoTime.nullable(),
  createdAt: isoTime,
});
export const couponPageResponseSchema = z.object({
  items: z.array(couponResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});

export const previewCouponSchema = z.object({ subtotalVnd: z.coerce.number().int().min(0).max(2_147_483_647) });
export type PreviewCouponDto = z.output<typeof previewCouponSchema>;
export const couponPreviewResponseSchema = couponResponseSchema.pick({
  code: true,
  benefitType: true,
  discountPercent: true,
  fixedAmountVnd: true,
  maxDiscountVnd: true,
  maxShippingVnd: true,
  minOrderVnd: true,
  cartType: true,
  expiresAt: true,
});
