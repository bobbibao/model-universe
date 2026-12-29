import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { INewProposal, Proposal, ProposalState } from '../../domain/proposal.entity.js';

/** With the application it came from, and the admin in whose name. */
export interface IProposalOrigin {
  readonly application: string;
  readonly userId: number;
}

export interface IProposalRepository {
  /** Answers with its id; `null` while another one of the same kind is open for the product. */
  add(proposal: INewProposal, transaction: ITransaction): Promise<number | null>;
  lock(
    by: { readonly id: number } | { readonly changeId: number },
    transaction: ITransaction,
  ): Promise<Proposal | null>;
  save(proposal: Proposal, transaction: ITransaction): Promise<void>;
  /** The newest first. */
  list(
    states: readonly ProposalState[],
    page: IPageRequest,
  ): Promise<IPage<{ readonly proposal: Proposal; readonly origin: IProposalOrigin }>>;
}

export const PROPOSAL_REPOSITORY = Symbol('PROPOSAL_REPOSITORY');
