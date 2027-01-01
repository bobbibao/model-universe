import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { idSchema, vndSchema } from '#platform/http/request.schema.js';
import { externalReferenceSchema } from '../../../payments/index.js';
import { ACCOUNT_NUMBER_PATTERN, BANK_BIN_PATTERN } from '../../domain/bank-account.js';
import { PAYOUT_STATES } from '../../domain/payout.js';

export const beforeRefundSchema = idSchema.optional();

const reason = z.string().trim().min(1).max(1000);
const isoTime = z.iso.datetime();

export const requestRefundSchema = z.object({
  amountVnd: vndSchema,
  reason,
  account: z.object({
    bank: z.string().trim().regex(BANK_BIN_PATTERN, 'Choose the receiving bank from the list.'),
    number: z.string().trim().regex(ACCOUNT_NUMBER_PATTERN, 'The account number must be 4 to 34 digits.'),
    holder: z.string().trim().min(1).max(150),
  }),
});
export type RequestRefundDto = z.output<typeof requestRefundSchema>;

export const decideRefundSchema = z.object({
  isApproved: z.boolean(),
  reason,
  expectedVersion: z.int().min(0),
});
export type DecideRefundDto = z.output<typeof decideRefundSchema>;

export const sendPayoutSchema = z.object({ expectedVersion: z.int().min(0) });
export type SendPayoutDto = z.output<typeof sendPayoutSchema>;

/** No amount: it is always the whole refund. */
export const confirmManualRefundSchema = z.object({
  externalReference: externalReferenceSchema,
  photoIds: z
    .array(idSchema)
    .min(1, 'Add at least one photo of the transfer.')
    .max(12)
    .refine((ids) => new Set(ids).size === ids.length, 'Send each photo once.'),
});
export type ConfirmManualRefundDto = z.output<typeof confirmManualRefundSchema>;

const status = z.enum(['requested', 'approved', 'completed', 'rejected', 'reconciliation']);

/** What the customer sees of their own request. */
export const requestedRefundResponseSchema = z.object({
  id: z.int(),
  status,
  amountVnd: z.int(),
  createdAt: isoTime,
});

export const refundResponseSchema = requestedRefundResponseSchema.extend({
  version: z.int(),
  purpose: z.enum(['purchase_refund', 'hold_refund', 'pawn_credit_refund', 'pawn_disposal_surplus']),
  entityId: z.int(),
  reason: z.string(),
  account: z.object({ bank: personal(z.string()), number: personal(z.string()), holder: personal(z.string()) }),
  accountHash: personal(z.string()),
  requestedByUserId: z.int(),
  approvedByUserId: z.int().nullable(),
  externalReference: z.string().nullable(),
  completedAt: isoTime.nullable(),
  history: z.array(
    z.object({
      action: z.string(),
      at: isoTime,
      by: z.int().optional(),
      reason: z.string().optional(),
      reference: z.string().optional(),
      photos: z.array(z.object({ id: z.int(), sha256: z.string() })).optional(),
    }),
  ),
  isAutomatic: z.boolean(),
  paidFrom: z
    .object({
      paymentSourceIds: z.array(z.int()),
      bankName: personal(z.string().nullable()),
      maskedAccount: personal(z.string()),
      paidVnd: z.int(),
    })
    .nullable(),
  payout: z
    .object({
      referenceId: z.string(),
      state: z.enum(['SUBMITTING', ...PAYOUT_STATES]),
      providerId: z.string().optional(),
      transactionId: z.string().optional(),
      checkedAt: isoTime.optional(),
    })
    .nullable(),
});

export const refundPageResponseSchema = z.object({
  refunds: z.array(refundResponseSchema),
  nextBefore: z.int().nullable(),
  isManual: z.boolean(),
  isPayoutEnabled: z.boolean(),
  isAutomatic: z.boolean(),
});

export const refundToSourcePreviewResponseSchema = z.object({
  amountVnd: z.int(),
  obstacle: z
    .enum([
      'no_source',
      'missing_account',
      'several_accounts',
      'paid_less_than_refund',
      'no_customer',
      'nothing_owed',
      'cancellation_fee',
      'existing_refund',
    ])
    .nullable(),
  account: z
    .object({
      bankName: personal(z.string().nullable()),
      maskedAccount: personal(z.string()),
      accountName: personal(z.string().nullable()),
    })
    .nullable(),
  isAutomatic: z.boolean(),
  perRefundCapVnd: z.int(),
  dailyLeftVnd: z.int().nullable(),
});
