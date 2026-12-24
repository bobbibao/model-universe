import { addDays } from '#common/domain/business-day.js';
import type { IPeriod } from '#common/domain/period.js';

/** Longer periods are drawn by month. */
const MAX_DAILY_POINTS = 92;
const DAY_MS = 86_400_000;
const ACTIVE_DAYS = 90;
const AT_RISK_DAYS = 180;
const BROWSING_DAYS = 30;

export type Granularity = 'day' | 'month';
export const granularityOf = ({ days }: Pick<IPeriod, 'days'>): Granularity =>
  days > MAX_DAILY_POINTS ? 'month' : 'day';

/** `YYYY-MM-DD` or `YYYY-MM`, the oldest first. */
export const bucketsOf = ({ from, days }: Pick<IPeriod, 'from' | 'days'>, granularity: Granularity): string[] => {
  const length = granularity === 'day' ? 'YYYY-MM-DD'.length : 'YYYY-MM'.length;
  return [...new Set(Array.from({ length: days }, (_, index) => addDays(from, index).slice(0, length)))];
};

export interface IBand {
  readonly from: number;
  /** Not included; `null` is everything above. */
  readonly to: number | null;
  readonly count: number;
  readonly amountVnd: number;
}
export interface IBandRow {
  readonly band: number;
  readonly count: number;
  readonly amountVnd: number;
}

/** The bands with something in them, the lowest first. `edges` are those of `bandOf`. */
export const bandsOf = (edges: readonly number[], rows: readonly IBandRow[]): IBand[] =>
  rows
    .map(({ band, count, amountVnd }) => ({ from: edges[band - 1] ?? 0, to: edges[band] ?? null, count, amountVnd }))
    .toSorted((one, other) => one.from - other.from);

export const daysBetween = (from: Date, to: Date): number =>
  Math.max(0, Math.floor((to.getTime() - from.getTime()) / DAY_MS));

export const CUSTOMER_SEGMENTS = ['new', 'active', 'at_risk', 'lapsed', 'browsing', 'dormant'] as const;
export type CustomerSegment = (typeof CUSTOMER_SEGMENTS)[number];

interface ICustomerActivity {
  readonly firstOrderAt: Date | null;
  readonly lastOrderAt: Date | null;
  readonly lastSeenAt: Date | null;
}

/** Where a customer stands at the end of a period: by their last order, or else by whether they still look around. */
export const segmentOf = (
  { firstOrderAt, lastOrderAt, lastSeenAt }: ICustomerActivity,
  { startsAt, endsAt }: Pick<IPeriod, 'startsAt' | 'endsAt'>,
): CustomerSegment => {
  if (!firstOrderAt || !lastOrderAt)
    return lastSeenAt && daysBetween(lastSeenAt, endsAt) <= BROWSING_DAYS ? 'browsing' : 'dormant';
  if (firstOrderAt >= startsAt) return 'new';
  const days = daysBetween(lastOrderAt, endsAt);
  if (days <= ACTIVE_DAYS) return 'active';
  return days <= AT_RISK_DAYS ? 'at_risk' : 'lapsed';
};
