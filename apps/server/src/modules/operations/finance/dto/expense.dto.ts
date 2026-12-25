import { z } from 'zod';
import { pageQueryFields, periodQueryFields, POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';
import { COST_BASES, COST_CATEGORIES, MAX_COST_QUANTITY, MAX_COST_VND } from '../policies/expense.policy.js';

const MAX_NOTE_LENGTH = 1000;
const id = z.int().min(1).max(POSTGRES_INTEGER_MAX);
/** The invoice or the reason: every entry in the books can be explained. */
const note = z.string().trim().min(1).max(MAX_NOTE_LENGTH);

export const listExpensesSchema = z.object({ ...pageQueryFields, ...periodQueryFields });
export type ListExpensesDto = z.output<typeof listExpensesSchema>;

export const recordExpenseSchema = z.object({
  costTypeId: id,
  /** Given, the expense is refused when the price or unit changed since the admin saw it. */
  expectedTypeVersion: z.int().min(1).optional(),
  orderId: id.nullable().default(null),
  quantity: z.number().positive().max(MAX_COST_QUANTITY).multipleOf(0.001),
  /** Left out: the usual price of the cost type. */
  unitCostVnd: z.int().min(0).max(MAX_COST_VND).optional(),
  incurredOn: z.iso.date(),
  note,
});
export type RecordExpenseDto = z.output<typeof recordExpenseSchema>;

export const reverseExpenseSchema = z.object({ note });
export type ReverseExpenseDto = z.output<typeof reverseExpenseSchema>;

export const expenseResponseSchema = z.object({
  id: z.int(),
  costTypeId: z.int(),
  typeVersion: z.int(),
  orderId: z.int().nullable(),
  name: z.string(),
  category: z.enum(COST_CATEGORIES),
  basis: z.enum(COST_BASES),
  unit: z.string(),
  quantity: z.number(),
  unitCostVnd: z.int(),
  amountVnd: z.int(),
  incurredOn: z.iso.date(),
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
