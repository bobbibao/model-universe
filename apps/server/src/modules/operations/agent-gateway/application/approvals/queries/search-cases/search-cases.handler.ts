import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { z } from 'zod';
import { AGENT_SERVER, type IAgentServer } from '../../ports/agent-server.interface.js';
import { answerOf } from '../../services/agent-answer.js';
import { type IFinishedCase, SearchCasesQuery } from './search-cases.query.js';

/** The conversations and the memory of customers lie beside them in the same store. */
const CASES = ['cases'];

const foundSchema = z.object({
  items: z.array(
    z.object({
      key: z.string(),
      updated_at: z.string(),
      value: z.object({
        kind: z.string().nullish(),
        outcome: z.string().nullish(),
        verdict: z.string().nullish(),
        text: z.string().default(''),
        lessons: z.array(z.string()).default([]),
        closed_at: z.string().nullish(),
      }),
    }),
  ),
});

@QueryHandler(SearchCasesQuery)
export class SearchCasesHandler implements IQueryHandler<SearchCasesQuery> {
  constructor(@Inject(AGENT_SERVER) private readonly server: IAgentServer) {}

  async execute({ words, limit, userId }: SearchCasesQuery): Promise<readonly IFinishedCase[]> {
    const actor = { role: 'owner', subject: String(userId) } as const;
    const body = { namespace_prefix: CASES, limit, ...(words && { query: words }) };
    const found = answerOf(await this.server.send({ actor, method: 'POST', path: '/store/items/search', body }));
    return foundSchema.parse(found).items.map(({ key: threadId, updated_at: updatedAt, value }) => ({
      threadId,
      kind: value.kind ?? null,
      outcome: value.outcome ?? null,
      verdict: value.verdict ?? null,
      story: value.text,
      lessons: value.lessons,
      closedAt: new Date(value.closed_at ?? updatedAt).toISOString(),
    }));
  }
}
