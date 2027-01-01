import { MEETING_SLOTS } from '@mu/domain';
import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { bankReferenceSchema, idSchema, vndSchema } from '#platform/http/request.schema.js';
import { meetingWishSchema } from '../../../shipping/index.js';
import { DELIVERY_METHODS, HOLD_STATUSES } from '../../domain/hold.entity.js';
import { HOLD_PAYMENT_KINDS } from '../../domain/hold-ledger.js';
import { HOLD_RULE_VERSION, MAX_EXTENSION_DAYS, MAX_HOLD_QUANTITY } from '../../domain/hold-terms.js';

const MAX_FILES = 10;
const text = (maxLength: number) => z.string().trim().min(1).max(maxLength);
const optionalText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .nullish()
    .transform((value) => (value === '' ? null : (value ?? null)));
const reason = text(1000);

export const quoteHoldSchema = z.object({
  productId: idSchema,
  quantity: z.int().min(1).max(MAX_HOLD_QUANTITY),
  couponCode: optionalText(64).transform((code) => code?.toUpperCase() ?? null),
});
export type QuoteHoldDto = z.output<typeof quoteHoldSchema>;

export const createHoldSchema = quoteHoldSchema.extend({
  /** Made once for each hold the customer confirms, so that sending it twice never makes two. */
  requestKey: bankReferenceSchema,
  termsAccepted: z.literal(true),
  /** The version the page showed. */
  termsVersion: z.literal(HOLD_RULE_VERSION),
  expectedTotalVnd: vndSchema,
});
export type CreateHoldDto = z.output<typeof createHoldSchema>;

export const payHoldSchema = z.object({ amountVnd: vndSchema, locale: z.enum(['vi', 'en']).default('vi') });
export type PayHoldDto = z.output<typeof payHoldSchema>;

const contact = {
  recipientName: text(255),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s.-]{8,15}$/, 'Enter a valid phone number.'),
  note: optionalText(500),
};
export const requestDeliverySchema = z.discriminatedUnion('deliveryMethod', [
  z.object({
    deliveryMethod: z.literal('delivery'),
    recipient: z.object({
      ...contact,
      address: z.string().trim().min(4).max(255),
      ward: optionalText(255),
      district: optionalText(255),
      city: text(255),
    }),
  }),
  z.object({
    deliveryMethod: z.literal('pickup'),
    recipient: z.object(contact),
    /** When the customer comes; staff confirm the time on the order. */
    meeting: meetingWishSchema,
  }),
]);
export type RequestDeliveryDto = z.output<typeof requestDeliverySchema>;

export const attachEvidenceSchema = z.object({ evidenceIds: z.array(idSchema).min(1).max(MAX_FILES) });
export type AttachEvidenceDto = z.output<typeof attachEvidenceSchema>;

export const reasonSchema = z.object({ reason });
export type ReasonDto = z.output<typeof reasonSchema>;

/** Staff write down money they saw on the bank statement, never money the customer says they sent. */
export const recordHoldTransferSchema = z.object({
  amountVnd: vndSchema,
  externalReference: bankReferenceSchema,
  bankEvidenceReference: z.string().trim().min(8).max(255),
  reason,
  moneyVerified: z.literal(true),
});
export type RecordHoldTransferDto = z.output<typeof recordHoldTransferSchema>;

export const reverseHoldPaymentSchema = recordHoldTransferSchema.omit({ bankEvidenceReference: true });
export type ReverseHoldPaymentDto = z.output<typeof reverseHoldPaymentSchema>;

export const extendHoldSchema = z.object({ days: z.int().min(1).max(MAX_EXTENSION_DAYS), reason });
export type ExtendHoldDto = z.output<typeof extendHoldSchema>;

export const resolveDisputeSchema = z.object({ legalReference: z.string().trim().min(8).max(255), reason });
export type ResolveDisputeDto = z.output<typeof resolveDisputeSchema>;

const vnd = z.int();
const isoTime = z.iso.datetime();
const record = z.record(z.string(), z.unknown());

export const holdQuoteResponseSchema = z.object({
  canBeHeld: z.boolean(),
  totalVnd: vnd,
  merchandiseVnd: vnd,
  discountVnd: vnd,
  voucherRefusal: z.string().nullable(),
  minimumInitialVnd: vnd,
  ruleVersion: z.literal(HOLD_RULE_VERSION),
  terms: z.string(),
  days: z.array(z.int()),
});

const holdSchema = z.object({
  id: z.int(),
  customerUserId: z.int(),
  productId: z.int(),
  productName: z.string(),
  imageUrl: z.string(),
  quantity: z.int(),
  unitPriceVnd: vnd,
  originalMerchandiseVnd: vnd,
  discountVnd: vnd,
  totalVnd: vnd,
  paidVnd: vnd,
  remainingVnd: vnd,
  minimumInitialVnd: vnd,
  paymentState: z.enum(['NOT_ACTIVATED', 'HOLD_ACTIVE', 'PAID_IN_FULL']),
  status: z.enum(HOLD_STATUSES),
  startedAt: isoTime.nullable(),
  expiresAt: isoTime.nullable(),
  extensionDays: z.int(),
  isStockHeld: z.boolean(),
  deliveryMethod: z.enum(DELIVERY_METHODS).nullable(),
  recipient: z
    .object({
      recipientName: personal(z.string()),
      phone: personal(z.string()),
      address: personal(z.string()),
      ward: personal(z.string().nullable()),
      district: personal(z.string().nullable()),
      city: personal(z.string()),
      note: personal(z.string().nullable()),
      meeting: z
        .object({ date: z.string(), slot: z.enum(MEETING_SLOTS), note: personal(z.string().nullable()) })
        .nullable(),
    })
    .nullable(),
  orderId: z.int().nullable(),
  /** `legacy` for holds of the old shop, which are only read. */
  ruleVersion: z.string(),
  policyVersion: z.int(),
  acceptedTerms: record.nullable(),
  couponCode: z.string().nullable(),
  benefitSnapshot: record.nullable(),
  depositTransferredVnd: vnd,
  depositTransferredAt: isoTime.nullable(),
  needsReconciliation: z.boolean(),
  isDisputed: z.boolean(),
  isPaymentReversed: z.boolean(),
  snapshot: record,
  createdAt: isoTime,
});
export const holdsResponseSchema = z.array(holdSchema);

const customer = z.object({
  name: personal(z.string()),
  email: personal(z.string()),
  phone: personal(z.string().nullable()),
});
const adminHoldSchema = holdSchema.extend({ customer: customer.nullable() });
export const adminHoldsResponseSchema = z.array(adminHoldSchema);

const payment = z.object({
  id: z.int(),
  kind: z.enum(HOLD_PAYMENT_KINDS),
  amountVnd: vnd,
  externalReference: z.string(),
  reason: z.string(),
  createdAt: isoTime,
});
const event = z.object({ id: z.int(), action: z.string(), reason: z.string().nullable(), createdAt: isoTime });
export const requestedHoldRefundResponseSchema = z.object({
  id: z.int(),
  status: z.enum(['requested', 'approved', 'completed', 'rejected', 'reconciliation']),
  amountVnd: vnd,
  createdAt: isoTime,
});
const money = {
  unallocatedVnd: vnd,
  refundedVnd: vnd,
  forfeitedVnd: vnd,
  unresolvedDepositVnd: vnd,
  evidence: z.array(
    z.object({ id: z.int(), originalName: personal(z.string()), mimeType: z.string(), createdAt: isoTime }),
  ),
  refunds: z.array(requestedHoldRefundResponseSchema),
};

export const ownHoldResponseSchema = holdSchema.extend({
  ...money,
  payments: z.array(payment),
  events: z.array(event),
  isOnlinePayment: z.boolean(),
  transfer: z.object({
    memo: z.string(),
    account: z.object({ bankName: z.string(), accountNumber: z.string(), accountHolder: z.string() }).nullable(),
  }),
});

export const holdDetailResponseSchema = adminHoldSchema.extend({
  events: z.array(event),
  money: z
    .object({ ...money, payments: z.array(payment.extend({ actorUserId: z.int(), metadata: personal(record) })) })
    .nullable(),
});
