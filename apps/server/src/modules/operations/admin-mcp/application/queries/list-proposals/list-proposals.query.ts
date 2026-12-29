import { Query } from '@nestjs/cqrs';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { IProposalProps, ProposalState } from '../../../domain/proposal.entity.js';

export interface IProposalView extends Pick<
  IProposalProps,
  'change' | 'changeId' | 'createdAt' | 'decidedAt' | 'id' | 'productId' | 'state' | 'why'
> {
  readonly productName: string;
  readonly sku: string;
  readonly application: string;
  /** In whose name the application works. */
  readonly proposedFor: string;
  readonly decidedBy: string | null;
  /** The price or the stock is another one now, so nobody can approve it any more. */
  readonly isOutdated: boolean;
}

/** The newest first. */
export class ListProposalsQuery extends Query<IPage<IProposalView>> {
  constructor(
    /** All of them, when empty. */
    readonly states: readonly ProposalState[],
    readonly page: IPageRequest,
  ) {
    super();
  }
}
