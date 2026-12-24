export const DAY_MS = 86_400_000;

/** The least a platform takes, and more than this shop spends in years. */
export const MIN_DAILY_BUDGET_VND = 10_000;
export const MAX_BUDGET_VND = 1_000_000_000;
export const MAX_AD_DAYS = 30;

/** The money for ads of one month: what may be spent, what the ads hold, and what the platforms reported. */
export interface IMonthlyBudget {
  readonly capVnd: number;
  readonly reservedVnd: number;
  readonly spentVnd: number;
}

/** A platform can spend more than was reserved; what is left then counts from the spend. */
export const remainingVnd = ({ capVnd, reservedVnd, spentVnd }: IMonthlyBudget): number =>
  capVnd - Math.max(reservedVnd, spentVnd);

/** Days a change of the daily budget still works for: a started day counts, and one is the least. */
export const daysLeft = (now: Date, endsAt: Date): number =>
  Math.max(1, Math.ceil((endsAt.getTime() - now.getTime()) / DAY_MS));

/** A start that has passed means now: an approval that came late changes nothing else. */
export const startOf = (startsAt: Date | null, now: Date): Date => (startsAt && startsAt > now ? startsAt : now);
