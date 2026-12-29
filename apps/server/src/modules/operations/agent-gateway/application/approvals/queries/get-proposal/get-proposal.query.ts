import { Query } from '@nestjs/cqrs';

interface IProposedAction {
  /** What it does, in Vietnamese. */
  readonly description: string;
  /** The route of the Agent API it calls, and exactly what it sends there. */
  readonly endpoint: string;
  readonly body: Readonly<Record<string, unknown>>;
}

interface IProposedOption {
  readonly optionId: string;
  readonly title: string;
  readonly rationale: string;
  readonly tier: string | null;
  /** What its ads and discounts can cost together. */
  readonly totalVnd: number;
  readonly isRecommended: boolean;
  /** All its actions in words. */
  readonly work: string;
  readonly actions: readonly IProposedAction[];
}

export interface IProposalView {
  readonly threadId: string;
  readonly summary: string;
  readonly expiresAt: string | null;
  readonly options: readonly IProposedOption[];
}

/** One proposal that waits for a decision, with everything each option would do. */
export class GetProposalQuery extends Query<IProposalView> {
  constructor(
    readonly threadId: string,
    readonly userId: number,
  ) {
    super();
  }
}
