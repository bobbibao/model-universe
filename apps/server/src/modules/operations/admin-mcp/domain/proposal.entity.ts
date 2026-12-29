import { ConflictError } from '#common/domain/errors.js';

export const PROPOSAL_STATES = ['open', 'approved', 'rejected', 'undone'] as const;
export type ProposalState = (typeof PROPOSAL_STATES)[number];

interface IPrices<Current extends number | null = number> {
  /** S; an older product has none. */
  readonly sellingPriceVnd: Current;
  readonly listPriceVnd: number;
  readonly buybackPriceVnd: Current;
}
interface IStockFact {
  readonly stock: number;
}

/** What the application saw, and what it proposes instead. */
type ProposedChange =
  | { readonly kind: 'price'; readonly before: IPrices<number | null>; readonly after: IPrices }
  | {
      readonly kind: 'stock';
      readonly before: IStockFact;
      readonly after: IStockFact;
      /** One of the reasons `inventory` knows. */
      readonly stockReason: string;
    };

export interface INewProposal {
  readonly changeId: number;
  readonly productId: number;
  readonly change: ProposedChange;
  /** In the words of the application, for the admin who decides. */
  readonly why: string;
}

export interface IProposalProps extends INewProposal {
  readonly id: number;
  readonly state: ProposalState;
  readonly decidedByUserId: number | null;
  readonly decidedAt: Date | null;
  readonly createdAt: Date;
}

/** A price or a count nobody uses until an admin approves it on the admin site. */
export class Proposal {
  private constructor(private current: IProposalProps) {}

  /** For repositories only. */
  static restore(props: IProposalProps): Proposal {
    return new Proposal(props);
  }

  get props(): IProposalProps {
    return this.current;
  }

  /** It ends once, whoever comes first. */
  end(state: Exclude<ProposalState, 'open'>, userId: number, now: Date): void {
    if (this.current.state !== 'open')
      throw new ConflictError('The proposal is not open any more.', { reason: 'PROPOSAL_CLOSED' });
    this.current = { ...this.current, state, decidedByUserId: userId, decidedAt: now };
  }
}
