import { z } from 'zod';
import { pageQueryFields, periodQueryFields } from '#platform/http/request.schema.js';
import { PAYMENT_METHODS } from '../../finance/index.js';
import { CAPITAL_KINDS, MAX_CAPITAL_VND } from '../policies/capital.policy.js';

const MAX_NOTE_LENGTH = 1000;
const MAX_NAME_LENGTH = 100;
/** The reason: every entry in the books can be explained. */
export const noteSchema = z.string().trim().min(1).max(MAX_NOTE_LENGTH);
export const amountSchema = z.int().min(1).max(MAX_CAPITAL_VND);

export const listCapitalSchema = z.object({
  ...pageQueryFields,
  ...periodQueryFields,
  kind: z.enum(CAPITAL_KINDS).optional(),
});
export type ListCapitalDto = z.output<typeof listCapitalSchema>;

export const recordCapitalSchema = z.object({
  /** `OPENING` once: everything that was put in before this book, without what is in the stock. */
  kind: z.enum(CAPITAL_KINDS),
  contributor: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  amountVnd: amountSchema,
  effectiveOn: z.iso.date(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  note: noteSchema,
});
export type RecordCapitalDto = z.output<typeof recordCapitalSchema>;

export const reverseCapitalSchema = z.object({ note: noteSchema });

export const capitalEntryResponseSchema = z.object({
  id: z.int(),
  kind: z.enum(CAPITAL_KINDS),
  contributor: z.string(),
  /** Below zero when it takes another entry back. */
  amountVnd: z.int(),
  effectiveOn: z.iso.date(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  note: z.string(),
  /** The entry this one takes back. */
  reversesId: z.int().nullable(),
  recordedByUserId: z.int(),
  createdAt: z.iso.datetime(),
});
export type CapitalEntryDto = z.output<typeof capitalEntryResponseSchema>;

export const listedCapitalEntryResponseSchema = capitalEntryResponseSchema.extend({ isReversed: z.boolean() });
export type ListedCapitalEntryDto = z.output<typeof listedCapitalEntryResponseSchema>;
export const capitalEntryPageResponseSchema = z.object({
  items: z.array(listedCapitalEntryResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
  /** The capital from before this book is entered: it is not entered twice. */
  hasOpening: z.boolean(),
});
export type CapitalEntryPageDto = z.output<typeof capitalEntryPageResponseSchema>;
