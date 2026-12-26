import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventSourceParserStream } from 'eventsource-parser/stream';
import { z } from 'zod';
import { UnavailableError } from '#common/domain/errors.js';
import { AGENT_SERVER, type IAgentServer } from '../../application/approvals/ports/agent-server.interface.js';
import type {
  ICustomerPlanner,
  ICustomerPlannerCall,
} from '../../application/assistant/ports/customer.planner.interface.js';

const ROUND_MS = 90_000;
const MAX_LENGTH = 1_000_000;

const pieceSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('products'), productIds: z.array(z.int()) }),
  z.object({ type: z.literal('answer'), delta: z.string() }),
  z.object({ type: z.literal('restart') }),
]);
/** Every node of the graph tells what its models cost; one that did nothing returns nothing. */
const costSchema = z.record(z.string(), z.object({ costVnd: z.int().min(0).default(0) }).nullable());
/** What a node of the graph returned, by its name. */
const updateSchema = z.object({ plan: z.object({ decision: z.record(z.string(), z.unknown()) }) });

/**
 * Runs the customer graph once, without a thread. The graph, the role and the address are fixed here: nothing of the
 * browser chooses them. An admin who shops is a customer too.
 */
@Injectable()
export class AgentCustomerPlanner implements ICustomerPlanner {
  private readonly logger = new Logger(AgentCustomerPlanner.name);

  constructor(@Inject(AGENT_SERVER) private readonly server: IAgentServer) {}

  async decide(call: ICustomerPlannerCall): Promise<unknown> {
    try {
      return await this.run(call);
    } catch (error) {
      if (error instanceof UnavailableError || call.signal.aborted) throw error;
      this.logger.warn(`The customer graph gave no answer: ${error instanceof Error ? error.message : 'unknown'}`);
      throw new UnavailableError('The assistant is unavailable. Try again later.', {
        reason: 'AGENT_UNAVAILABLE',
        isRetryable: true,
        cause: error,
      });
    }
  }

  private async run({ subject, request, signal, onPiece, onCost }: ICustomerPlannerCall): Promise<unknown> {
    const { status, content } = await this.server.send({
      actor: { role: 'customer', subject },
      method: 'POST',
      path: '/runs/stream',
      body: {
        assistant_id: 'customer_assistant',
        input: { request: { ...request, stream: true } },
        stream_mode: ['custom', 'updates'],
        on_disconnect: 'cancel',
      },
      signal: AbortSignal.any([signal, AbortSignal.timeout(ROUND_MS)]),
    });
    if (!('events' in content)) throw new Error(`The Agent Server answered ${status}.`);
    const messages = content.events
      .pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>)
      .pipeThrough(new EventSourceParserStream({ maxBufferSize: MAX_LENGTH }));
    let decision: unknown;
    let length = 0;
    for await (const { event, data } of messages) {
      length += data.length;
      if (length > MAX_LENGTH) throw new Error('The answer is too long.');
      if (event === 'error') throw new Error('The run failed.');
      if (event === 'custom') {
        const piece = pieceSchema.safeParse(JSON.parse(data));
        if (piece.success) onPiece(piece.data);
      }
      if (event === 'updates') {
        const update: unknown = JSON.parse(data);
        for (const node of Object.values(costSchema.safeParse(update).data ?? {})) onCost(node?.costVnd ?? 0);
        decision = updateSchema.safeParse(update).data?.plan.decision ?? decision;
      }
    }
    if (decision === undefined) throw new Error('The run ended without a decision.');
    return decision;
  }
}
