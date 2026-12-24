import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { AgentCapability } from '../../domain/capability.js';
import type { IMeasuredOutcome, OutcomeVerdict } from '../../domain/outcome.js';

export interface IOutcomeRepository {
  add(outcome: IMeasuredOutcome, transaction: ITransaction): Promise<void>;
  /** The latest first. */
  latestVerdicts(capability: AgentCapability, limit: number, transaction: ITransaction): Promise<OutcomeVerdict[]>;
}

export const OUTCOME_REPOSITORY = Symbol('OUTCOME_REPOSITORY');
