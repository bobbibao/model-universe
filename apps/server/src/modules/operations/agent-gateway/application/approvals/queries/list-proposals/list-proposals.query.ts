import { Query } from '@nestjs/cqrs';

export interface IWaitingProposal {
  readonly threadId: string;
  readonly title: string;
  readonly kind: string | null;
  readonly severity: string | null;
  readonly changedAt: string;
}

/** What the agent proposed and nobody decided yet, the latest first. */
export class ListProposalsQuery extends Query<readonly IWaitingProposal[]> {
  constructor(readonly userId: number) {
    super();
  }
}
