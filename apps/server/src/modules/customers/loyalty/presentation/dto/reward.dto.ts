import { z } from 'zod';
import { personal } from '#platform/http/personal.js';

const isoTime = z.iso.datetime();
const line = z.string().trim().max(500);
const optionalLine = line.nullish().transform((value) => (value === '' ? null : (value ?? null)));

/** Written by the client once per attempt; the same key again changes nothing more. */
export const requestKeySchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9:_.-]{8,128}$/)
  .toUpperCase();
export const reasonSchema = z.string().trim().min(1).max(1000);

/** A day or moment in any form a browser sends. */
export const dateTextSchema = z
  .string()
  .max(40)
  .refine((date) => Number.isFinite(Date.parse(date)), 'Enter a date.');

export const redeemRewardSchema = z.object({ rewardKey: z.string().max(40), requestKey: requestKeySchema });
export type RedeemRewardDto = z.output<typeof redeemRewardSchema>;

export const giftDeliverySchema = z.object({
  shipping: z.object({
    recipientName: line.min(1),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s.-]{8,15}$/, 'Enter a valid phone number.'),
    address: line.min(4),
    ward: optionalLine,
    district: optionalLine,
    city: line.min(1),
    note: optionalLine,
  }),
});
export type GiftDeliveryDto = z.output<typeof giftDeliverySchema>;

const text = z.string();
export const memberRewardResponseSchema = z.object({
  id: z.int(),
  userId: z.int(),
  requestKey: text,
  rewardKey: text,
  pointsCost: z.int(),
  rewardSnapshot: z.record(text, z.unknown()),
  couponId: z.int().nullable(),
  giftProductId: z.int().nullable(),
  status: z.enum(['issued', 'requested', 'fulfilled']),
  shipping: z
    .object({
      recipientName: personal(text),
      phone: personal(text),
      address: personal(text),
      ward: personal(text.nullable()),
      district: personal(text.nullable()),
      city: personal(text),
      note: personal(text.nullable()),
    })
    .nullable(),
  fulfillmentReference: text.nullable(),
  fulfilledAt: isoTime.nullable(),
  createdAt: isoTime,
});
export const staffRewardResponseSchema = memberRewardResponseSchema.extend({ fulfilledByUserId: z.int().nullable() });

export const giftResponseSchema = z.object({
  id: z.int(),
  productId: z.int(),
  titleEn: text,
  titleVi: text,
  pointsCost: z.int(),
  isActive: z.boolean(),
});

export const ledgerKindSchema = z.enum([
  'earn',
  'reverse',
  'redeem',
  'adjust',
  'historical',
  'checkin',
  'wheel',
  'mission',
]);
export const memberLedgerResponseSchema = z.object({
  id: z.int(),
  userId: z.int(),
  sourceReference: text,
  kind: ledgerKindSchema,
  balanceDelta: z.int(),
  lifetimeDelta: z.int(),
  usedDelta: z.int(),
  policyVersion: z.int(),
  reason: text,
  details: z.record(text, z.unknown()),
  createdAt: isoTime,
});
