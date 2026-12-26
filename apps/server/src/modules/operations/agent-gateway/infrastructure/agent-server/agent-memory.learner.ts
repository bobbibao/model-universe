import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AGENT_SERVER, type IAgentServer } from '../../application/approvals/ports/agent-server.interface.js';
import type { ILearnRequest, IMemoryLearner } from '../../application/assistant/ports/memory.learner.interface.js';
import { FACT_KINDS } from '../../domain/assistant/customer-fact.js';

const factSchema = z.object({
  kind: z.enum(FACT_KINDS),
  text: z.string().min(1).max(160),
  quote: z.string().min(1).max(300),
  learnedAt: z.iso.datetime({ offset: true }).transform((moment) => new Date(moment)),
});
const learnedSchema = z.object({ facts: z.array(factSchema).max(100), costVnd: z.int().min(0).default(0) });

/** Runs the memory graph as the shop itself: no customer may start it. */
@Injectable()
export class AgentMemoryLearner implements IMemoryLearner {
  constructor(@Inject(AGENT_SERVER) private readonly server: IAgentServer) {}

  async learn(request: ILearnRequest): Promise<z.output<typeof learnedSchema>> {
    const { status, content } = await this.server.send({
      actor: { role: 'system', subject: 'shop-worker' },
      method: 'POST',
      path: '/runs/wait',
      body: { assistant_id: 'customer_memory', input: { request } },
    });
    if (status !== 200 || !('json' in content)) throw new Error(`The Agent Server answered ${status}.`);
    return learnedSchema.parse(content.json);
  }
}
