import type { AgentCapability } from '../shared/capability.js';

export type OutcomeVerdict = 'positive' | 'negative' | 'inconclusive';

/** What a campaign of the agent brought, measured by the agent afterwards. */
export interface IMeasuredOutcome {
  readonly threadId: string;
  readonly campaignRef: string | null;
  readonly capability: AgentCapability;
  readonly verdict: OutcomeVerdict;
  readonly incrementalRevenueVnd: number;
  readonly incrementalProfitVnd: number;
  readonly spendVnd: number;
  /** From 0 to 1. */
  readonly confidence: number | null;
  readonly measuredAt: Date;
  readonly details: object | null;
}

/** After so many negative outcomes in a row, the agent has to ask again before it uses the capability. */
export const NEGATIVES_IN_A_ROW = 2;

export const isToBeAskedAgain = (latest: readonly OutcomeVerdict[]): boolean =>
  latest.length >= NEGATIVES_IN_A_ROW && latest.every((verdict) => verdict === 'negative');
