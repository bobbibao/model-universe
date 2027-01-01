import { z } from 'zod';
import {
  bankReferenceSchema,
  pageQueryFields,
  periodQueryFields,
  POSTGRES_INTEGER_MAX,
} from '#platform/http/request.schema.js';
import {
  COST_BASES,
  COST_CATEGORIES,
  COST_GROUPS,
  MAX_COST_QUANTITY,
  MAX_COST_VND,
  PAYMENT_METHODS,
} from '../policies/expense.policy.js';

const MAX_NOTE_LENGTH = 1000;
const MAX_DOCUMENT_CODE_LENGTH = 200;
const MAX_SEARCH_LENGTH = 100;
const id = z.int().min(1).max(POSTGRES_INTEGER_MAX);
/** The invoice or the reason: every entry in the books can be explained. */
const note = z.string().trim().min(1).max(MAX_NOTE_LENGTH);

export const listExpensesSchema = z.object({
  ...pageQueryFields,
  ...periodQueryFields,
  group: z.enum(COST_GROUPS).optional(),
  category: z.enum(COST_CATEGORIES).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  recordedByUserId: z.coerce.number().pipe(id).optional(),
  /** A part of the name, the note or the code of the document. */
  q: z.string().trim().max(MAX_SEARCH_LENGTH).default(''),
});
export type ListExpensesDto = z.output<typeof listExpensesSchema>;

const quantity = z.number().positive().max(MAX_COST_QUANTITY).multipleOf(0.001);
/** Left out: the usual price of the cost type. */
const unitCostVnd = z.int().min(0).max(MAX_COST_VND).optional();
/** An invoice, a contract or a stock receipt. Payments of the same one share it. */
const documentCode = z.string().trim().min(1).max(MAX_DOCUMENT_CODE_LENGTH).nullable().default(null);
/** How the money left. The same transfer is booked once. */
const paymentFields = {
  paymentMethod: z.enum(PAYMENT_METHODS).nullable().default(null),
  bankReference: bankReferenceSchema.nullable().default(null),
};

export const recordExpenseSchema = z.object({
  costTypeId: id,
  /** Given, the expense is refused when the price or unit changed since the admin saw it. */
  expectedTypeVersion: z.int().min(1).optional(),
  orderId: id.nullable().default(null),
  quantity,
  unitCostVnd,
  incurredOn: z.iso.date(),
  documentCode,
  ...paymentFields,
  note,
});
export type RecordExpenseDto = z.output<typeof recordExpenseSchema>;

export const reverseExpenseSchema = z.object({
  note,
  /** The day the money came back. Left out: the day of the expense, which was a mistake then. */
  incurredOn: z.iso.date().optional(),
});
export type ReverseExpenseDto = z.output<typeof reverseExpenseSchema>;

export const expenseResponseSchema = z.object({
  id: z.int(),
  costTypeId: z.int(),
  typeVersion: z.int(),
  orderId: z.int().nullable(),
  name: z.string(),
  category: z.enum(COST_CATEGORIES),
  group: z.enum(COST_GROUPS),
  basis: z.enum(COST_BASES),
  unit: z.string(),
  quantity: z.number(),
  unitCostVnd: z.int(),
  amountVnd: z.int(),
  incurredOn: z.iso.date(),
  paymentMethod: z.enum(PAYMENT_METHODS).nullable(),
  documentCode: z.string().nullable(),
  bankReference: z.string().nullable(),
  /** The payment to a customer for a unit, booked by the shop itself. */
  buybackRequestId: z.int().nullable(),
  note: z.string(),
  recordedByUserId: z.int(),
  /** The entry this one takes back. */
  reversesId: z.int().nullable(),
  createdAt: z.iso.datetime(),
});
export type ExpenseDto = z.output<typeof expenseResponseSchema>;

const listedExpenseResponseSchema = expenseResponseSchema.extend({ isReversed: z.boolean() });
export type ListedExpenseDto = z.output<typeof listedExpenseResponseSchema>;

export const expensePageResponseSchema = z.object({
  items: z.array(listedExpenseResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});

export const saveExpenseDraftSchema = z.object({
  costTypeId: id,
  orderId: id.nullable().default(null),
  quantity,
  unitCostVnd,
  plannedOn: z.iso.date(),
  documentCode,
  note,
});
export type SaveExpenseDraftDto = z.output<typeof saveExpenseDraftSchema>;

/** The version the admin saw. */
const expectedVersion = z.int().min(1);
export const removeExpenseDraftSchema = z.object({ expectedVersion });

export const payExpenseDraftSchema = z.object({ expectedVersion, paidOn: z.iso.date(), ...paymentFields });
export type PayExpenseDraftDto = z.output<typeof payExpenseDraftSchema>;

export const expenseDraftResponseSchema = z.object({
  id: z.int(),
  costTypeId: z.int(),
  orderId: z.int().nullable(),
  name: z.string(),
  category: z.enum(COST_CATEGORIES),
  unit: z.string(),
  quantity: z.number(),
  unitCostVnd: z.int(),
  amountVnd: z.int(),
  plannedOn: z.iso.date(),
  documentCode: z.string().nullable(),
  note: z.string(),
  recordedByUserId: z.int(),
  version: z.int(),
});
export type ExpenseDraftDto = z.output<typeof expenseDraftResponseSchema>;
export const expenseDraftsResponseSchema = z.array(expenseDraftResponseSchema);
export const removedExpenseDraftResponseSchema = z.object({ removed: z.literal(true) });
