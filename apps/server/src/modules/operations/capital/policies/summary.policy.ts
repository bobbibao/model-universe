import { addDays, weekStartOf } from '#common/domain/business-day.js';
import type { ISpending } from '../../finance/index.js';
import type { CapitalKind } from './capital.policy.js';
import { unallocatedVnd, weekEndOf } from './profit.policy.js';

/** Everything until the end of the period; what was taken back has an opposite entry. */
export interface ICapitalFacts {
  readonly entries: readonly { readonly kind: CapitalKind; readonly day: string; readonly amountVnd: number }[];
  readonly spending: readonly ISpending[];
  /** The latest version of each week an admin closed. */
  readonly weeks: readonly { readonly weekStart: string; readonly netProfitVnd: number }[];
  readonly allocations: readonly {
    readonly weekStart: string;
    readonly eligibleVnd: number;
    readonly reinvestVnd: number;
    readonly withdrawVnd: number;
  }[];
  readonly payouts: readonly { readonly paidOn: string; readonly amountVnd: number }[];
}

export const PERIOD_UNITS = ['week', 'month'] as const;
export type PeriodUnit = (typeof PERIOD_UNITS)[number];

interface IDays {
  readonly from: string;
  readonly to: string;
}

const lastDayOfMonth = (day: string): string =>
  new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 'YYYY-MM-DD'.length);

/** The weeks from Monday, or the months, of these days; the first and the last can be cut. */
export const splitDays = ({ from, to }: IDays, unit: PeriodUnit): IDays[] => {
  const parts: IDays[] = [];
  for (let day = from; day <= to;) {
    const end = unit === 'week' ? weekEndOf(weekStartOf(day)) : lastDayOfMonth(day);
    const last = end < to ? end : to;
    parts.push({ from: day, to: last });
    day = addDays(last, 1);
  }
  return parts;
};

const sum = <T>(items: readonly T[], amountOf: (item: T) => number): number =>
  items.reduce((total, item) => total + amountOf(item), 0);

/** The Mondays of finished weeks in these days that nobody closed, from the first week the book knows. */
const countMissingWeeks = ({ entries, weeks }: ICapitalFacts, { from, to }: IDays, today: string): number => {
  const closed = new Set(weeks.map(({ weekStart }) => weekStart));
  const known = [...entries.map(({ day }) => weekStartOf(day)), ...closed].sort();
  const [first] = known;
  if (first === undefined) return 0;
  const start = weekStartOf(from) < from ? addDays(weekStartOf(from), 7) : from;
  let missing = 0;
  for (let week = start < first ? first : start; week <= to && weekEndOf(week) < today; week = addDays(week, 7))
    if (!closed.has(week)) missing++;
  return missing;
};

/**
 * Capital, spending and profit of these days. The three never mix: capital is no revenue, taking it back is no expense, and
 * what the owner does with the profit changes neither the profit nor the spending. A week belongs to the day it starts on.
 */
export const summarizeDays = (facts: ICapitalFacts, days: IDays, today: string) => {
  const { from, to } = days;
  const within = (day: string): boolean => day >= from && day <= to;
  const effect = ({ kind, amountVnd }: ICapitalFacts['entries'][number]) =>
    kind === 'WITHDRAW' ? -amountVnd : amountVnd;
  const moved = (kind: CapitalKind): number =>
    sum(
      facts.entries.filter((entry) => entry.kind === kind && within(entry.day)),
      ({ amountVnd }) => amountVnd,
    );
  const spent = (group: ISpending['group']): number =>
    sum(
      facts.spending.filter((entry) => entry.group === group && within(entry.day)),
      ({ amountVnd }) => amountVnd,
    );
  const reinvested = (allocations: ICapitalFacts['allocations']) => sum(allocations, ({ reinvestVnd }) => reinvestVnd);

  const openingCapitalVnd = sum(
    facts.entries.filter(({ day }) => day < from),
    effect,
  );
  const initialCapitalVnd = moved('OPENING');
  const addedVnd = moved('ADD');
  const withdrawnVnd = moved('WITHDRAW');
  const closingCapitalVnd = openingCapitalVnd + initialCapitalVnd + addedVnd - withdrawnVnd;

  const purchaseVnd = spent('PURCHASE');
  const operatingVnd = spent('OPERATING');
  const investmentOtherVnd = spent('INVESTMENT_OTHER');

  const weeks = facts.weeks.filter(({ weekStart }) => within(weekStart));
  const weeksToDate = facts.weeks.filter(({ weekStart }) => weekStart <= to);
  const allocations = facts.allocations.filter(({ weekStart }) => within(weekStart));
  const allocationsToDate = facts.allocations.filter(({ weekStart }) => weekStart <= to);
  const payouts = facts.payouts.filter(({ paidOn }) => within(paidOn));
  const internalCapitalVnd = reinvested(allocationsToDate);
  return {
    ...days,
    openingCapitalVnd,
    initialCapitalVnd,
    addedVnd,
    withdrawnVnd,
    closingCapitalVnd,

    purchaseVnd,
    operatingVnd,
    investmentOtherVnd,
    spentVnd: purchaseVnd + operatingVnd + investmentOtherVnd,

    /** `null`, never 0, when nobody closed a week of these days. */
    netProfitVnd: weeks.length > 0 ? sum(weeks, ({ netProfitVnd }) => netProfitVnd) : null,
    missingWeeks: countMissingWeeks(facts, days, today),
    cumulativeProfitVnd: sum(weeksToDate, ({ netProfitVnd }) => netProfitVnd),
    reinvestedVnd: reinvested(allocations),
    distributedVnd: sum(allocations, ({ withdrawVnd }) => withdrawVnd),
    unallocatedVnd: unallocatedVnd(weeksToDate, allocationsToDate),
    paidVnd: sum(payouts, ({ amountVnd }) => amountVnd),
    pendingVnd:
      sum(allocationsToDate, ({ withdrawVnd }) => withdrawVnd) -
      sum(
        facts.payouts.filter(({ paidOn }) => paidOn <= to),
        ({ amountVnd }) => amountVnd,
      ),

    openingBusinessCapitalVnd:
      openingCapitalVnd + reinvested(facts.allocations.filter(({ weekStart }) => weekStart < from)),
    internalCapitalVnd,
    businessCapitalVnd: closingCapitalVnd + internalCapitalVnd,
  };
};
