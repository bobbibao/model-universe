import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ForbiddenError, NotFoundError } from '#common/domain/errors.js';
import { type AgentServerMethod, isReadRoute, threadOf } from '../../../domain/approvals/agent-route.policy.js';
import { AGENT_SERVER, type IAgentActor, type IAgentServer } from '../ports/agent-server.interface.js';

const PROPOSALS = 'improvement';
const CASES = 'cases';

const objectSchema = z.record(z.string(), z.unknown()).catch({});
const proposalSchema = z.object({ metadata: z.object({ graph: z.literal(PROPOSALS) }) });

/**
 * What staff of the AI area see of the Agent Server: its proposals and what it learned from them. The conversations of
 * customers and admins, the memory and the learned answers lie in the same threads and store.
 */
@Injectable()
export class ReaderGate {
  constructor(@Inject(AGENT_SERVER) private readonly server: IAgentServer) {}

  /** The body to send, narrowed to what staff may read. */
  async admit(actor: IAgentActor, method: AgentServerMethod, path: string, written: unknown): Promise<object> {
    if (!isReadRoute(method, path)) throw new ForbiddenError('You are not permitted to perform this action.');
    const threadId = threadOf(path);
    if (threadId !== null) await this.requireProposal(actor, threadId);
    const body = objectSchema.parse(written);
    if (path === '/threads/search')
      return { ...body, metadata: { ...objectSchema.parse(body.metadata), graph: PROPOSALS } };
    return path === '/store/items/search' ? { ...body, namespace_prefix: [CASES] } : body;
  }

  private async requireProposal(actor: IAgentActor, threadId: string): Promise<void> {
    const { content } = await this.server.send({ actor, method: 'GET', path: `/threads/${threadId}` });
    if (!('json' in content) || !proposalSchema.safeParse(content.json).success)
      throw new NotFoundError('The proposal was not found.');
  }
}
