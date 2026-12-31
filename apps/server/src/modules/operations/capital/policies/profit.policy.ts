import { addDays } from '#common/domain/business-day.js';

const DAYS_TO_SUNDAY = 6;
export const weekEndOf = (weekStart: string): string => addDays(weekStart, DAYS_TO_SUNDAY);

const total = <T>(items: readonly T[], amountOf: (item: T) => number): number =>
  items.reduce((sum, item) => sum + amountOf(item), 0);

/** All profit so far without what was divided already. Below zero it is a loss that comes first. */
export const unallocatedVnd = (
  weeks: readonly { readonly netProfitVnd: number }[],
  /** Those that were taken back count with their opposite entry. */
  allocations: readonly { readonly eligibleVnd: number }[],
): number => total(weeks, ({ netProfitVnd }) => netProfitVnd) - total(allocations, ({ eligibleVnd }) => eligibleVnd);

/**
 * How much of the profit of a week can be divided: what is left of it after the losses nobody made up for. Never more than
 * all weeks together still have, so a week that is divided late cannot take what a later loss used up.
 */
export const eligibleProfitVnd = (netProfitVnd: number, unallocated: number): number =>
  Math.max(0, Math.min(netProfitVnd, unallocated));
