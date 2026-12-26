import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { COPILOT_TOOLS, plannedActionOf } from '#modules/operations/agent-gateway/domain/approvals/copilot-tool.js';
import { requestHash } from '#modules/operations/agent-gateway/domain/actions/request-hash.js';
import { signActorToken } from '#modules/operations/agent-gateway/infrastructure/agent-server/actor-token.js';

const read = (name: string): unknown =>
  JSON.parse(
    readFileSync(new URL(`../../../../../../packages/contracts/test-vectors/${name}`, import.meta.url), 'utf8'),
  );

it('the token for the Agent Server is the one the contract shows', async () => {
  const { secret, vectors } = z
    .object({
      secret: z.string(),
      vectors: z.array(
        z.object({
          name: z.string(),
          token: z.string(),
          claims: z.object({ sub: z.string(), iat: z.int() }).optional(),
        }),
      ),
    })
    .parse(read('actor-token.json'));
  for (const [name, role] of [
    ['web-owner', 'owner'],
    ['web-customer', 'customer'],
    ['web-guest', 'customer'],
  ] as const) {
    const { token, claims } = vectors.find((vector) => vector.name === name)!;
    expect(await signActorToken({ role, subject: claims!.sub }, secret, claims!.iat)).toBe(token);
  }
});

describe('the write tools of the copilot', () => {
  const body = z.record(z.string(), z.unknown());
  const { thread_id: threadId, cases } = z
    .object({
      thread_id: z.string(),
      cases: z.array(
        z.object({
          tool: z.string(),
          tool_call_id: z.string(),
          args: body,
          endpoint: z.string(),
          body,
          idempotency_key: z.string(),
          body_hash: z.string(),
          editable_fields: z.array(z.string()),
          protective: z.boolean(),
        }),
      ),
    })
    .parse(read('copilot/write-tools.json'));

  it('are those of the contract', () => {
    expect(new Set(cases.map(({ tool }) => tool))).toEqual(new Set(COPILOT_TOOLS.keys()));
  });

  it.each(cases)('$tool becomes the request the agent sends', ({ tool: name, tool_call_id: id, args, ...expected }) => {
    const action = plannedActionOf(threadId, { id, name, args })!;
    expect(action).toEqual({
      actionId: id,
      endpoint: expected.endpoint,
      body: expected.body,
      idempotencyKey: expected.idempotency_key,
      editableFields: expected.editable_fields,
    });
    expect(requestHash(action.endpoint, action.body)).toBe(expected.body_hash);
    expect(COPILOT_TOOLS.get(name)!.isProtective).toBe(expected.protective);
  });
});
