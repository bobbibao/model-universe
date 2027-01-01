import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AGENT_SERVER, type IAgentServer } from '../../application/approvals/ports/agent-server.interface.js';
import type { IReflex, IReflexBook } from '../../application/assistant/ports/reflex-book.interface.js';
import type { TurnOutcome } from '../../domain/assistant/turn-outcome.policy.js';

const count = z.int().min(0);
const SHOWN_EXAMPLES = 6;
const reflexSchema = z
  .object({
    id: z.string(),
    locale: z.string(),
    template: z.string(),
    examples: z.array(z.string()),
    status: z.enum(['shadow', 'on', 'off']),
    ownerOff: z.boolean(),
    ...{ hits: count, unhelped: count, matches: count, misses: count },
    taught: z.boolean().default(false),
  })
  // A taught one knows dozens of ways to ask.
  .transform(({ taught, examples, ...reflex }) => ({
    ...reflex,
    isTaught: taught,
    examples: examples.slice(0, SHOWN_EXAMPLES),
  }));
const listed = z.object({ reflexes: z.array(reflexSchema) });
const switched = z.object({ reflex: reflexSchema.nullable() });
const learned = z.object({ learned: z.array(reflexSchema) });
const recorded = z.object({ recorded: z.int() });

/** Runs the graph as the shop itself, one job for each request; who may ask is checked before. */
@Injectable()
export class AgentReflexBook implements IReflexBook {
  constructor(@Inject(AGENT_SERVER) private readonly server: IAgentServer) {}

  async list(): Promise<readonly IReflex[]> {
    return (await this.run({ do: 'list' }, listed)).reflexes;
  }

  async switch(id: string, isOn: boolean): Promise<IReflex | null> {
    return (await this.run({ do: 'switch', id, on: isOn }, switched)).reflex;
  }

  async learn(): Promise<readonly IReflex[]> {
    return (await this.run({ do: 'learn' }, learned)).learned;
  }

  async tellOutcomes(outcomes: ReadonlyMap<string, TurnOutcome>): Promise<void> {
    await this.run({ do: 'outcomes', outcomes: Object.fromEntries(outcomes) }, recorded);
  }

  private async run<TResult>(job: object, resultSchema: z.ZodType<TResult>): Promise<TResult> {
    const { status, content } = await this.server.send({
      actor: { role: 'system', subject: 'shop-worker' },
      method: 'POST',
      path: '/runs/wait',
      body: { assistant_id: 'customer_reflexes', input: { request: job } },
    });
    if (status !== 200 || !('json' in content)) throw new Error(`The Agent Server answered ${status}.`);
    return z.object({ result: resultSchema }).parse(content.json).result;
  }
}
