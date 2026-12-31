import { z } from 'zod';
import { POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';
import { WHEEL_LIMITS } from '../../domain/points/wheel.policy.js';

const upTo = (max: number) => z.int().min(1).max(max);
const minOrderVnd = z.int().min(0).max(POSTGRES_INTEGER_MAX);

export const wheelPrizeTermsSchema = z.object({
  label: z.string().trim().min(1).max(WHEEL_LIMITS.labelLength),
  weight: upTo(WHEEL_LIMITS.weight),
  prize: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('points'), points: upTo(WHEEL_LIMITS.points) }),
    z.object({
      kind: z.literal('voucher'),
      percent: upTo(WHEEL_LIMITS.percent),
      maxDiscountVnd: upTo(WHEEL_LIMITS.maxDiscountVnd),
      minOrderVnd,
    }),
    z.object({ kind: z.literal('freeship'), maxShippingVnd: upTo(WHEEL_LIMITS.maxShippingVnd), minOrderVnd }),
    z.object({ kind: z.literal('none') }),
  ]),
  validDays: upTo(WHEEL_LIMITS.validDays),
  isActive: z.boolean(),
});
export type WheelPrizeTermsDto = z.output<typeof wheelPrizeTermsSchema>;

export const wheelPrizeKindResponseSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('points'), points: z.int() }),
  z.object({ kind: z.literal('voucher'), percent: z.int(), maxDiscountVnd: z.int(), minOrderVnd: z.int() }),
  z.object({ kind: z.literal('freeship'), maxShippingVnd: z.int(), minOrderVnd: z.int() }),
  z.object({ kind: z.literal('none') }),
]);
export const wheelPrizeResponseSchema = z.object({
  id: z.int(),
  label: z.string(),
  weight: z.int(),
  prize: wheelPrizeKindResponseSchema,
  validDays: z.int(),
  isActive: z.boolean(),
});
export const wheelPrizesResponseSchema = z.array(wheelPrizeResponseSchema);

export const wheelStatisticsResponseSchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  players: z.int(),
  prizes: z.array(
    z.object({
      label: z.string(),
      kind: z.enum(['points', 'voucher', 'freeship', 'none']),
      wins: z.int(),
      points: z.int(),
      vouchers: z.int(),
      usedVouchers: z.int(),
      discountVnd: z.int(),
      revenueVnd: z.int(),
    }),
  ),
  days: z.array(z.object({ day: z.iso.date(), spins: z.int() })),
});
