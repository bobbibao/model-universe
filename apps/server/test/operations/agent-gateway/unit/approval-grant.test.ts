import { readFileSync } from 'node:fs';
import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { DEFAULT_AGENT_SETTINGS } from '#modules/operations/agent-gateway/domain/agent-settings.js';
import { canonicalJson, requestHash } from '#modules/operations/agent-gateway/domain/request-hash.js';
import { JoseGrantVerifier } from '#modules/operations/agent-gateway/infrastructure/jose-grant.verifier.js';

const readVectors = (name: string): unknown =>
  JSON.parse(
    readFileSync(new URL(`../../../../../../packages/contracts/test-vectors/${name}`, import.meta.url), 'utf8'),
  );

describe('the hash of a request', () => {
  const { vectors } = z
    .object({
      vectors: z.array(
        z.object({
          name: z.string(),
          endpoint: z.string(),
          body: z.unknown(),
          canonical: z.string(),
          hash: z.string(),
        }),
      ),
    })
    .parse(readVectors('hash/request-hash.json'));

  it.each(vectors)('is the one the agent computes: $name', ({ endpoint, body, canonical, hash }) => {
    expect(canonicalJson(body)).toBe(canonical);
    expect(requestHash(endpoint, body)).toBe(hash);
  });
});

it('the settings of the agent start as the contract says', () => {
  const { defaults } = z
    .object({
      defaults: z.object({
        'growth.enabled': z.boolean(),
        'growth.goal': z.object({ margin_floor_pct: z.number() }),
        autonomy: z.record(z.string(), z.string()),
      }),
    })
    .parse(readVectors('agent-settings.json'));
  expect(DEFAULT_AGENT_SETTINGS).toEqual({
    isAgentEnabled: defaults['growth.enabled'],
    marginFloorPercent: defaults['growth.goal'].margin_floor_pct,
    modes: defaults.autonomy,
  });
});

describe('an approval grant', () => {
  const secret = 'a secret of this test only, long enough';
  const body = { skus: ['A1'], percent: 20, duration_days: 7 };
  const action = {
    action_id: 'a1',
    endpoint: 'pricing/discounts',
    idempotency_key: 'thread:a1',
    body_hash: requestHash('pricing/discounts', body),
  };
  const request = {
    actionId: 'a1',
    endpoint: action.endpoint,
    idempotencyKey: action.idempotency_key,
    requestHash: action.body_hash,
  };
  const now = Math.floor(Date.now() / 1000);
  const sign = (claims: object = {}, key = secret) =>
    new SignJWT({ typ: 'approval', jti: 'j1', sub: '9', iat: now, exp: now + 60, actions: [action], ...claims })
      .setProtectedHeader({ alg: 'HS256' })
      .sign(new TextEncoder().encode(key));
  const verifier = new JoseGrantVerifier(secret);

  it('covers exactly the request a person approved', async () => {
    expect(await verifier.verify(await sign(), request)).toMatchObject({ grant: { jti: 'j1', sub: '9' } });
  });

  it.each([
    ['another action', { ...request, actionId: 'a2' }, 'action a2 is not in the grant'],
    ['no action', { ...request, actionId: null }, 'action (none) is not in the grant'],
    ['another endpoint', { ...request, endpoint: 'tasks' }, 'grant covers pricing/discounts, not tasks'],
    ['another key', { ...request, idempotencyKey: 'x' }, 'idempotency key differs from the approved one'],
    [
      'another body',
      { ...request, requestHash: requestHash('pricing/discounts', { ...body, percent: 30 }) },
      'body differs from the approved one',
    ],
  ])('does not cover %s', async (_, asked, problem) => {
    expect(await verifier.verify(await sign(), asked)).toEqual({ problem });
  });

  it('ends after its time, and needs our signature and its own type', async () => {
    const problemOf = async (token: string) => verifier.verify(token, request);
    expect(await problemOf(await sign({ exp: now - 60 }))).toEqual({ problem: 'grant expired' });
    expect(await problemOf(await sign({}, 'the secret of somebody else, also long'))).toEqual({
      problem: 'invalid approval grant',
    });
    expect(await problemOf(await sign({ typ: 'actor' }))).toEqual({ problem: 'not an approval grant' });
    expect(await problemOf('nonsense')).toEqual({ problem: 'invalid approval grant' });
  });

  it('is worth nothing while the shop has no secret', async () => {
    expect(await new JoseGrantVerifier(undefined).verify(await sign(), request)).toEqual({
      problem: 'AGENT_APPROVAL_SECRET is not configured',
    });
  });
});
