import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AGENT_SERVER, type IAgentServer } from '../../ports/agent-server.interface.js';
import { answerOf } from '../../services/agent-answer.js';
import { proposalThreadsIn } from '../../thread-state.schema.js';
import { type IWaitingProposal, ListProposalsQuery } from './list-proposals.query.js';

/** As the inbox of the admin site asks. */
const WAITING = {
  metadata: { graph: 'improvement' },
  status: 'interrupted',
  limit: 100,
  sort_by: 'updated_at',
  sort_order: 'desc',
} as const;

@QueryHandler(ListProposalsQuery)
export class ListProposalsHandler implements IQueryHandler<ListProposalsQuery> {
  constructor(@Inject(AGENT_SERVER) private readonly server: IAgentServer) {}

  async execute({ userId }: ListProposalsQuery): Promise<readonly IWaitingProposal[]> {
    const actor = { role: 'owner', subject: String(userId) } as const;
    const found = answerOf(await this.server.send({ actor, method: 'POST', path: '/threads/search', body: WAITING }));
    return proposalThreadsIn(found).map(({ thread_id: threadId, updated_at: changedAt, metadata }) => ({
      threadId,
      title: metadata.title ?? '',
      kind: metadata.kind ?? null,
      severity: metadata.severity ?? null,
      changedAt: new Date(changedAt).toISOString(),
    }));
  }
}
