import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { idSchema } from '#platform/http/request.schema.js';
import { staffClaimResponseSchema } from './claim.dto.js';
import { memberLedgerResponseSchema, reasonSchema, requestKeySchema, staffRewardResponseSchema } from './reward.dto.js';

const MAX_POINTS = 2_147_483_647;
const title = z.string().trim().min(1).max(255);

export const addGiftSchema = z.object({
  productId: idSchema,
  pointsCost: z.int().min(1).max(MAX_POINTS),
  titleEn: title,
  titleVi: title,
});
export type AddGiftDto = z.output<typeof addGiftSchema>;

export const fulfillGiftSchema = z.object({
  fulfillmentReference: reasonSchema,
  /** Staff confirm that the gift really left. */
  handoverVerified: z.literal(true),
});
export type FulfillGiftDto = z.output<typeof fulfillGiftSchema>;

export const adjustPointsSchema = z.object({
  userId: idSchema,
  pointsDelta: z
    .int()
    .min(-MAX_POINTS)
    .max(MAX_POINTS)
    .refine((points) => points !== 0, 'Enter a number other than 0.'),
  reason: reasonSchema,
  requestKey: requestKeySchema,
});
export type AdjustPointsDto = z.output<typeof adjustPointsSchema>;

export const catchUpPointsSchema = z.object({ reason: reasonSchema, confirm: z.literal(true) });
export type CatchUpPointsDto = z.output<typeof catchUpPointsSchema>;

export const ledgerEntryResponseSchema = memberLedgerResponseSchema.extend({ actorUserId: z.int() });
export const caughtUpPointsResponseSchema = z.object({ orders: z.int(), points: z.int() });
export const loyaltyQueueResponseSchema = z.object({
  holds: z.object({
    returnControlDays: z.int().nullable(),
    orders: z.array(z.object({ orderId: z.int(), userId: z.int(), points: z.int(), creditsAt: z.iso.datetime() })),
  }),
  recordedPurchases: z.array(z.object({ claimId: z.int(), orderId: z.int().nullable() })),
  recordedOrders: z.array(z.int()),
  repeatedEvidence: z.array(z.array(z.int())),
  claims: z.array(staffClaimResponseSchema),
  gifts: z.array(staffRewardResponseSchema),
  customers: z.record(
    z.string(),
    z.object({
      id: z.int(),
      name: personal(z.string()),
      email: personal(z.string()),
      phone: personal(z.string().nullable()),
    }),
  ),
});
