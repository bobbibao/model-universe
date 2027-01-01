import { FULL_SHARE_BPS } from '@mu/domain';
import { z } from 'zod';
import { periodQueryFields } from '#platform/http/request.schema.js';
import { PAYMENT_METHODS } from '../../finance/index.js';
import { MAX_CAPITAL_VND } from '../policies/capital.policy.js';
import { amountSchema, noteSchema } from './capital-entry.dto.js';

const profit = z.int().min(-MAX_CAPITAL_VND).max(MAX_CAPITAL_VND);
/** In basis points: 70% is 7000. */
const share = z.int().min(0).max(FULL_SHARE_BPS);

export const listProfitWeeksSchema = z.object(periodQueryFields);
export type ListProfitWeeksDto = z.output<typeof listProfitWeeksSchema>;

const closeFields = {
  /** Of the result the owner saw; 0 when there was none. */
  expectedVersion: z.int().min(0),
  /** What it was checked against, or why it changed. */
  note: noteSchema,
};
export const closeWeekSchema = z.discriminatedUnion('source', [
  /** The profit of the report, as the owner saw it. */
  z.object({ ...closeFields, source: z.literal('REPORT'), expectedProfitVnd: profit }),
  /** A profit the owner checked by hand, for weeks the report cannot know. */
  z.object({ ...closeFields, source: z.literal('MANUAL'), netProfitVnd: profit }),
]);
export type CloseWeekDto = z.output<typeof closeWeekSchema>;

export const allocateProfitSchema = z
  .object({ reinvestBps: share, withdrawBps: share, expectedEligibleVnd: amountSchema, note: noteSchema })
  .refine(({ reinvestBps, withdrawBps }) => reinvestBps + withdrawBps === FULL_SHARE_BPS, {
    path: ['withdrawBps'],
    error: 'The two shares are 100% together.',
  });
export type AllocateProfitDto = z.output<typeof allocateProfitSchema>;

export const reverseSchema = z.object({ note: noteSchema });
export type ReverseDto = z.output<typeof reverseSchema>;

export const payProfitSchema = z.object({
  amountVnd: amountSchema,
  /** The money of the shop right now, counted by the owner. The shop does not know it by itself. */
  fundBalanceVnd: z.int().min(0).max(MAX_CAPITAL_VND),
  paidOn: z.iso.date(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  note: noteSchema,
});
export type PayProfitDto = z.output<typeof payProfitSchema>;

const weeklyProfitSchema = z.object({
  version: z.int(),
  netProfitVnd: z.int(),
  source: z.enum(['REPORT', 'MANUAL']),
  note: z.string(),
  closedByUserId: z.int(),
  createdAt: z.iso.datetime(),
});
export type WeeklyProfitDto = z.output<typeof weeklyProfitSchema>;

const payoutResponseSchema = z
  .object({
    id: z.int(),
    /** Below zero when it takes another one back. */
    amountVnd: z.int(),
    paidOn: z.iso.date(),
    paymentMethod: z.enum(PAYMENT_METHODS),
    /** The money of the shop before and after, as counted then; `null` for an entry that takes another one back. */
    fundBeforeVnd: z.int().nullable(),
    fundAfterVnd: z.int().nullable(),
    note: z.string(),
    reversesId: z.int().nullable(),
    isReversed: z.boolean(),
    paidByUserId: z.int(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'ProfitPayout' });
export type PayoutDto = z.output<typeof payoutResponseSchema>;

export const allocationResponseSchema = z.object({
  id: z.int(),
  weekStart: z.iso.date(),
  /** The profit it was made of. */
  netProfitVnd: z.int(),
  lossOffsetVnd: z.int(),
  eligibleVnd: z.int(),
  reinvestBps: z.int(),
  reinvestVnd: z.int(),
  withdrawVnd: z.int(),
  paidVnd: z.int(),
  pendingVnd: z.int(),
  note: z.string(),
  isReversed: z.boolean(),
  /** Why it was taken back. */
  reversalNote: z.string().nullable(),
  allocatedByUserId: z.int(),
  createdAt: z.iso.datetime(),
  payouts: z.array(payoutResponseSchema),
});
export type AllocationDto = z.output<typeof allocationResponseSchema>;

export const profitWeekSchema = z.object({
  weekStart: z.iso.date(),
  weekEnd: z.iso.date(),
  /** Sunday is over: the week can be closed. */
  isFinished: z.boolean(),
  result: weeklyProfitSchema.nullable(),
  /** The one that counts. */
  allocation: allocationResponseSchema.nullable(),
  /** What can be divided now; `null` before the week is closed and once it is divided. */
  eligibleVnd: z.int().nullable(),
});
export type ProfitWeekDto = z.output<typeof profitWeekSchema>;
export const profitWeeksResponseSchema = z.array(profitWeekSchema);

export const profitWeekDetailResponseSchema = profitWeekSchema.extend({
  /** What the books say today; it can differ from the closed profit when something was changed later. */
  report: z.object({
    netRevenueVnd: z.int(),
    cogsVnd: z.int().nullable(),
    expenseVnd: z.int(),
    /** `null` when something is missing; `quality` says what. */
    profitVnd: z.int().nullable(),
    orders: z.int(),
    quality: z.object({
      missingCostUnits: z.int(),
      missingRestockUnits: z.int(),
      missingListUnits: z.int(),
      unreviewedOrders: z.int(),
      partnerUnits: z.int(),
      mismatchOrders: z.int(),
      missingDeliveryDates: z.int(),
    }),
  }),
  /** Every version, the newest first. */
  results: z.array(weeklyProfitSchema),
  /** Those that were taken back too, the newest first. */
  allocations: z.array(allocationResponseSchema),
});
export type ProfitWeekDetailDto = z.output<typeof profitWeekDetailResponseSchema>;
