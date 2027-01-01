import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { bankReferenceSchema, idSchema, vndSchema } from '#platform/http/request.schema.js';
import { GUARANTEE_TRANSFER_KINDS } from '../../domain/guarantee.entity.js';
import { isoTime, reasonSchema, versionSchema } from './partner.dto.js';

/** What sellers do with the guarantee of their listing; the numbers are the ones they read. */
export const ownGuaranteeActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('accept'),
    expectedVersion: versionSchema,
    policyVersion: versionSchema,
    requiredVnd: vndSchema,
    termsAccepted: z.literal(true),
  }),
  z.object({ action: z.literal('cancel'), guaranteeId: idSchema }),
]);
export type OwnGuaranteeActionDto = z.output<typeof ownGuaranteeActionSchema>;

/** Staff write down money they saw on the bank statement, never money the seller says they sent. */
export const recordGuaranteeTransferSchema = z.object({
  guaranteeId: idSchema,
  kind: z.enum(GUARANTEE_TRANSFER_KINDS),
  amountVnd: vndSchema,
  externalReference: bankReferenceSchema,
  reason: reasonSchema,
  moneyVerified: z.literal(true),
  /** Needed for a refund: the money went to the account in the terms. */
  bankVerified: z.boolean().default(false),
  /** Needed for the refund of a listing that was on sale: no sale, return or complaint about it is open. */
  obligationsSettled: z.boolean().default(false),
});
export type RecordGuaranteeTransferDto = z.output<typeof recordGuaranteeTransferSchema>;

const quoteShape = {
  productValueVnd: z.int(),
  requiredVnd: z.int(),
  policyId: z.int(),
  policyVersion: z.int(),
  settings: z.record(z.string(), z.unknown()),
};

export const guaranteesResponseSchema = z.object({
  listingId: z.int(),
  listingVersion: z.int(),
  quote: z.object(quoteShape).nullable(),
  isPolicyRequired: z.boolean(),
  guarantees: z.array(
    z.object({
      id: z.int(),
      listingId: z.int(),
      partnerId: z.int(),
      listingVersion: z.int(),
      acceptedByUserId: z.int(),
      terms: z.object({
        ...quoteShape,
        bank: z.object({
          bankName: personal(z.string()),
          bankAccount: personal(z.string()),
          accountHolder: personal(z.string()),
        }),
        priceVnd: z.int(),
        quantity: z.int(),
        sku: z.string(),
        acceptedAt: isoTime,
      }),
      createdAt: isoTime,
      isCancelled: z.boolean(),
      heldVnd: z.int(),
      transfers: z.array(
        z.object({
          id: z.int(),
          guaranteeId: z.int(),
          kind: z.enum(GUARANTEE_TRANSFER_KINDS),
          amountVnd: z.int(),
          externalReference: z.string(),
          reason: z.string(),
          actorUserId: z.int(),
          createdAt: isoTime,
        }),
      ),
    }),
  ),
  transfer: z
    .object({
      guaranteeId: z.int(),
      amountVnd: z.int(),
      memo: z.string(),
      account: z.object({ bankName: z.string(), accountNumber: z.string(), accountHolder: z.string() }).nullable(),
    })
    .nullable(),
});
