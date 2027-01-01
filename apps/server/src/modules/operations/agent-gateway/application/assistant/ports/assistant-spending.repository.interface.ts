import type { ITransaction } from '#common/application/unit-of-work.interface.js';

/** What the models of the customer assistant cost, by the day of the shop's calendar (`YYYY-MM-DD`). */
export interface IAssistantSpendingRepository {
  findSpent(day: string): Promise<number>;
  /** From this day on. */
  sumSince(day: string): Promise<number>;
  /** The total of the day with it; answers that end at the same moment all count. */
  add(day: string, costVnd: number, transaction: ITransaction): Promise<number>;
}

export const ASSISTANT_SPENDING_REPOSITORY = Symbol('ASSISTANT_SPENDING_REPOSITORY');
