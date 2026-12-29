import { Command } from '@nestjs/cqrs';
import type { IApprover } from '../../approver.js';

export interface IProposalDecision {
  readonly decision: 'approve' | 'reject' | 'answer';
  /** Of an approval. */
  readonly optionId?: string | undefined;
  /** The total of the option, when it costs something. */
  readonly confirmTotalVnd?: number | undefined;
  readonly note?: string | undefined;
}

/** Approves an option of a proposal as it is, refuses the proposal, or answers the agent, which then proposes again. */
export class DecideProposalCommand extends Command<void> {
  constructor(
    readonly threadId: string,
    readonly wanted: IProposalDecision,
    readonly approver: IApprover,
  ) {
    super();
  }
}
