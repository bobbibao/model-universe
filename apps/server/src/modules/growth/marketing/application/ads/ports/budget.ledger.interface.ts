import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IMonthlyBudget } from '../../../domain/ads/budget.policy.js';

/** Which money, and which recorded action of the agent moved it. */
export interface IBudgetEntry {
  readonly adRef: string;
  readonly amountVnd: number;
  readonly agentActionId: number | null;
}

/**
 * The books of the ad budget. An ad reserves its whole budget in the month it is created and gives back what it did not
 * spend. Every call locks the month, so that ads created at once never reserve more than the owner's cap. Entries are
 * only added.
 */
export interface IBudgetLedger {
  read(now: Date, transaction: ITransaction): Promise<IMonthlyBudget>;
  /** `BUDGET_EXCEEDED` when the month has no room for it. */
  reserve(entry: IBudgetEntry, now: Date, transaction: ITransaction): Promise<void>;
  /** At most what the ad still holds; answers how much that was. */
  release(entry: IBudgetEntry, transaction: ITransaction): Promise<number>;
  spentByAd(adRef: string, transaction: ITransaction): Promise<number>;
  /** What a platform reported, in the month of that day. */
  recordSpend(adRef: string, amountVnd: number, day: string, transaction: ITransaction): Promise<void>;
}

export const BUDGET_LEDGER = Symbol('BUDGET_LEDGER');
