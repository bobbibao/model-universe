/** Of the price: the smallest deposit that holds the goods. */
export const MINIMUM_HOLD_PERCENT = 20;
/** The days a paid share buys, the smallest share first. Everything paid has no deadline. */
const TIERS = [
  { fromPercent: MINIMUM_HOLD_PERCENT, days: 10 },
  { fromPercent: 40, days: 15 },
  { fromPercent: 50, days: 25 },
  { fromPercent: 60, days: 30 },
  { fromPercent: 70, days: 45 },
] as const;

export const HOLD_DAYS: readonly number[] = TIERS.map(({ days }) => days);

/** The part of an amount, rounded up to a whole VND. */
const shareVnd = (totalVnd: number, percent: number): number => Math.ceil((totalVnd * percent) / 100);

/** The smallest deposit that holds the goods. */
export const minimumHoldVnd = (totalVnd: number): number => shareVnd(totalVnd, MINIMUM_HOLD_PERCENT);

export interface IHoldStep {
  readonly fromPercent: number;
  readonly days: number;
  /** The smallest deposit that buys these days. */
  readonly depositVnd: number;
}

/** What each larger deposit buys. */
export const holdSteps = (totalVnd: number): readonly IHoldStep[] =>
  TIERS.map((tier) => ({ ...tier, depositVnd: shareVnd(totalVnd, tier.fromPercent) }));

/** What to pay next: up to the next step, or everything that is left. */
export const nextHoldPaymentVnd = (totalVnd: number, paidVnd: number): number =>
  (holdSteps(totalVnd).find(({ depositVnd }) => depositVnd > paidVnd)?.depositVnd ?? totalVnd) - paidVnd;

/** Whole numbers are compared, never a rounded percentage. 0: nothing is held yet, or everything is paid. */
export const holdDays = (totalVnd: number, paidVnd: number): number => {
  const isValid = [totalVnd, paidVnd].every(Number.isSafeInteger) && totalVnd > 0 && paidVnd >= 0;
  if (!isValid || paidVnd > totalVnd) throw new RangeError('Invalid amount of a hold.');
  if (paidVnd === totalVnd) return 0;
  return TIERS.findLast(({ fromPercent }) => paidVnd * 100 >= totalVnd * fromPercent)?.days ?? 0;
};
