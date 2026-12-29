import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { ThreadReader } from '../../services/thread.reader.js';
import { findProposal } from '../../thread-state.schema.js';
import { GetProposalQuery, type IProposalView } from './get-proposal.query.js';

@QueryHandler(GetProposalQuery)
export class GetProposalHandler implements IQueryHandler<GetProposalQuery> {
  constructor(private readonly threads: ThreadReader) {}

  async execute({ threadId, userId }: GetProposalQuery): Promise<IProposalView> {
    // A thread that waits for no proposal, such as the chat of somebody, is none.
    const proposal = findProposal(await this.threads.readState(userId, threadId));
    if (!proposal) throw new NotFoundError('No such proposal waits for a decision.', { reason: 'NOTHING_TO_DECIDE' });
    return {
      threadId,
      summary: proposal.summary,
      expiresAt: proposal.expires_at ?? null,
      options: proposal.options.map(
        ({ option_id: optionId, title, rationale, tier, total_vnd: totalVnd, actions }) => ({
          ...{ optionId, title, rationale, tier: tier ?? null, totalVnd: totalVnd ?? 0 },
          isRecommended: optionId === proposal.recommended_option_id,
          work: actions.map(({ description, endpoint }) => description || endpoint).join('; '),
          actions: actions.map(({ description, endpoint, body }) => ({ description, endpoint, body })),
        }),
      ),
    };
  }
}
