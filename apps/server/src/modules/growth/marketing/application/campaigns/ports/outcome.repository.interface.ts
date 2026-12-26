import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { AgentCapability } from '../../../domain/shared/capability.js';
import type { IMeasuredOutcome, OutcomeVerdict } from '../../../domain/campaigns/outcome.js';

export interface IOutcomeCount {
  readonly outcomes: number;
  readonly nonNegative: number;
}

export interface IOutcomeRepository {
  add(outcome: IMeasuredOutcome, transaction: ITransaction): Promise<void>;
  /** The latest first. */
  latestVerdicts(capability: AgentCapability, limit: number, transaction: ITransaction): Promise<OutcomeVerdict[]>;
  /** Those measured since then. */
  count(capability: AgentCapability, since: Date, transaction: ITransaction): Promise<IOutcomeCount>;
}

export const OUTCOME_REPOSITORY = Symbol('OUTCOME_REPOSITORY');
