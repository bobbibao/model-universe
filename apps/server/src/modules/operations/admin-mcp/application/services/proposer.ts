import { Inject, Injectable } from '@nestjs/common';
import { ConflictError } from '#common/domain/errors.js';
import type { INewProposal } from '../../domain/proposal.entity.js';
import { type IProposalRepository, PROPOSAL_REPOSITORY } from '../ports/proposal.repository.interface.js';
import { ChangeRecorder, type IChangeRequest, type IRecordedChange } from './change.recorder.js';

/** Writes down what an application proposes. The numbers come from `check`, never from the application. */
@Injectable()
export class Proposer {
  constructor(
    private readonly recorder: ChangeRecorder,
    @Inject(PROPOSAL_REPOSITORY) private readonly proposals: IProposalRepository,
  ) {}

  async propose(
    request: IChangeRequest,
    { productId, why }: Pick<INewProposal, 'productId' | 'why'>,
    check: () => Promise<INewProposal['change']>,
  ): Promise<IRecordedChange> {
    const repeated = await this.recorder.findRepeated(request);
    if (repeated) return repeated;
    const change = await check();
    return this.recorder.once(
      request,
      () => Promise.resolve({ productId, before: { ...change.before }, after: { ...change.after } }),
      async (changeId, transaction) => {
        const id = await this.proposals.add({ changeId, productId, change, why }, transaction);
        if (id === null)
          throw new ConflictError('Another proposal of this kind is open for the product. Undo that one first.', {
            reason: 'PROPOSAL_OPEN',
          });
      },
    );
  }
}
