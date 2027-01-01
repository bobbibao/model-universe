import { z } from 'zod';
import { periodQueryFields } from '#platform/http/request.schema.js';
import { PERIOD_UNITS } from '../policies/summary.policy.js';

export const summaryQuerySchema = z.object({ ...periodQueryFields, groupBy: z.enum(PERIOD_UNITS).default('week') });
export type SummaryQueryDto = z.output<typeof summaryQuerySchema>;

/** Balances are those of the last day, everything else is what happened in the period. */
const periodSchema = z
  .object({
    from: z.iso.date(),
    to: z.iso.date(),
    openingCapitalVnd: z.int(),
    /** The capital from before this book, when it starts in this period. */
    initialCapitalVnd: z.int(),
    addedVnd: z.int(),
    withdrawnVnd: z.int(),
    closingCapitalVnd: z.int(),
    /** Money that left the shop, by kind. Capital and profit that were taken out are no spending. */
    purchaseVnd: z.int(),
    operatingVnd: z.int(),
    investmentOtherVnd: z.int(),
    spentVnd: z.int(),
    /** Of the weeks that start in the period; `null` when none is closed. */
    netProfitVnd: z.int().nullable(),
    /** Finished weeks nobody closed: the profit is without them. */
    missingWeeks: z.int(),
    cumulativeProfitVnd: z.int(),
    reinvestedVnd: z.int(),
    distributedVnd: z.int(),
    /** Below zero: a loss that comes before anything is divided. */
    unallocatedVnd: z.int(),
    paidVnd: z.int(),
    pendingVnd: z.int(),
    openingBusinessCapitalVnd: z.int(),
    /** All profit that stayed in the business. */
    internalCapitalVnd: z.int(),
    businessCapitalVnd: z.int(),
  })
  .meta({ id: 'CapitalPeriod' });

export const summaryResponseSchema = z.object({
  groupBy: z.enum(PERIOD_UNITS),
  total: periodSchema,
  periods: z.array(periodSchema),
  /** On the shelf now, whatever the period: the shop does not know what it was worth on an earlier day. */
  stock: z.object({ asOf: z.iso.datetime(), units: z.int(), valueVnd: z.int(), uncostedUnits: z.int() }),
});
export type SummaryDto = z.input<typeof summaryResponseSchema>;
