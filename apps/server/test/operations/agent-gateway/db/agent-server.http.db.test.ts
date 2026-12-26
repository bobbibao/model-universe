import { get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { decodeJwt, jwtVerify } from 'jose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestHash } from '#modules/operations/agent-gateway/domain/actions/request-hash.js';
import { startAgentServer } from '#test/fakes/fake-agent-server.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { type GatewayTestbed, startGateway } from '../gateway-testbed.js';

const T = '1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d';
const RUNS = `threads/${T}/runs`;
const ACTOR_SECRET = 'the actor secret of this test, long enough';
const ADMIN = { userId: 7, role: 'ADMIN' } as const;

const task = {
  action_id: 'task-1',
  type: 'create_task',
  endpoint: 'tasks',
  body: { title: 'Kiểm kho', assignee_role: 'warehouse', due_in_days: 2 },
  idempotency_key: `${T}:task:1`,
  editable_fields: ['title', 'due_in_days'],
};
const ad = {
  action_id: 'ads-2',
  type: 'create_ad',
  endpoint: 'marketing/ads',
  body: { ref: 'a-1', platform: 'meta', daily_budget_vnd: 200_000, duration_days: 7 },
  idempotency_key: `${T}:ads:2`,
  editable_fields: ['daily_budget_vnd'],
};
const PROPOSAL = {
  type: 'proposal_review',
  recommended_option_id: 'task',
  options: [
    { option_id: 'task', strategy: 'ops', tier: 'low', actions: [task] },
    { option_id: 'ads', strategy: 'ads', tier: 'high', total_vnd: 1_400_000, actions: [ad] },
    { option_id: 'do_nothing', strategy: 'do_nothing', actions: [] },
  ],
};
const discount = { skus: ['A1'], percent: 20, duration_days: 7 };
const memory = { file_path: '/memories/AGENTS.md', content: '- Không giảm quá 15%.\n' };
const COPILOT = {
  values: {
    messages: [
      { type: 'human', content: 'Giảm 20% cho A1' },
      {
        type: 'ai',
        content: '',
        tool_calls: [
          { id: 'call-a', name: 'get_stock', args: { skus: ['A1'] } },
          { id: 'call-b', name: 'apply_discount', args: discount },
          { id: 'call-c', name: 'pause_ad', args: { ref: 'ad-1' } },
          { id: 'call-d', name: 'write_file', args: memory },
        ],
      },
    ],
  },
  tasks: [
    {
      id: 't',
      interrupts: [
        {
          id: 'i',
          value: {
            action_requests: [
              { name: 'apply_discount', args: discount, description: 'Giảm 20%' },
              { name: 'write_file', args: memory },
            ],
            review_configs: [
              { action_name: 'apply_discount', allowed_decisions: ['approve', 'edit', 'reject'] },
              { action_name: 'write_file', allowed_decisions: ['approve', 'reject'] },
            ],
          },
        },
      ],
    },
  ],
};

let bed: GatewayTestbed;
let agent: Awaited<ReturnType<typeof startAgentServer>>;
beforeAll(async () => {
  agent = await startAgentServer();
  process.env.AGENT_SERVER_URL = agent.url;
  process.env.AGENT_ACTOR_SECRET = ACTOR_SECRET;
  bed = await startGateway();
});
afterAll(async () => {
  await bed.app.close();
  agent.close();
});
beforeEach(async () => {
  agent.reset();
  await bed.reset();
  await bed.sequelize.query('TRUNCATE agent_gateway.agent_approval');
});

type Admin = Parameters<typeof signedInAs>[0];
const post = async (path: string, body: object, admin: Admin = ADMIN) => {
  const answer = await bed.http().post(`/api/v1/admin/agent/server/${path}`).set(signedInAs(admin)).send(body);
  return { status: answer.status, body: answer.body as { reason?: string } };
};
/** The run the agent was asked for, without what was read before it. */
const forwarded = () => agent.received.find(({ route }) => route === `POST /${RUNS}`)?.body;
const waitFor = (state: object) => agent.answer(`GET /threads/${T}/state`, state);
const claimsOf = async (token: string) =>
  (await jwtVerify(token, new TextEncoder().encode(process.env.AGENT_APPROVAL_SECRET))).payload;

describe('the way to the Agent Server', () => {
  it('tells it which admin asks, and nothing of the browser', async () => {
    agent.answer('GET /store/items?key=a&namespace=b', { value: 1 });
    const answer = await bed
      .http()
      .get('/api/v1/admin/agent/server/store/items?key=a&namespace=b')
      .set({ ...signedInAs(ADMIN), Cookie: 'session=browser' });
    expect(answer.body).toEqual({ value: 1 });
    const { headers } = agent.received[0]!;
    expect(headers.cookie).toBeUndefined();
    const { payload } = await jwtVerify(
      headers.authorization!.replace('Bearer ', ''),
      new TextEncoder().encode(ACTOR_SECRET),
      { issuer: 'web-ecommerce', audience: 'shop-agent' },
    );
    expect(payload).toMatchObject({ typ: 'agent_actor', role: 'owner', sub: '7' });
  });

  it('shows staff of the AI area its proposals and cases, and lets them decide nothing', async () => {
    const staff = { userId: 5, role: 'STAFF', scopes: ['ai'] } as const;
    const read = async (path: string) =>
      (await bed.http().get(`/api/v1/admin/agent/server/${path}`).set(signedInAs(staff))).status;

    await post('threads/search', { metadata: { graph: 'assistant' }, limit: 5 }, staff);
    await post('store/items/search', { namespace_prefix: ['memory'] }, staff);
    expect(agent.received.map(({ body }) => body)).toEqual([
      { metadata: { graph: 'improvement' }, limit: 5 },
      { namespace_prefix: ['cases'] },
    ]);

    agent.answer(`GET /threads/${T}`, { metadata: { graph: 'improvement' } });
    waitFor({ values: {} });
    expect(await read(`threads/${T}/state`)).toBe(200);
    agent.answer(`GET /threads/${T}`, { metadata: { customer_owner: 'customer:9' } });
    expect(await read(`threads/${T}/state`)).toBe(404);

    agent.reset();
    expect((await post(RUNS, { assistant_id: 'improvement', command: { resume: {} } }, staff)).status).toBe(403);
    expect((await post('runs', { assistant_id: 'monitor' }, staff)).status).toBe(403);
    expect(await read('store/items?key=a&namespace=memory')).toBe(403);
    expect(agent.received).toEqual([]);
  });

  it('is only for admins and only for what the page needs', async () => {
    expect((await post('assistants/search', {}, { userId: 1, role: 'STAFF' })).status).toBe(403);
    for (const path of ['runs/crons', 'store/items', `${RUNS}/x/y`, 'threads/a%2Fb/runs'])
      expect((await post(path, {})).status).toBe(403);
    expect(agent.received).toEqual([]);
  });

  it('passes on what the Agent Server answers, but not that it does not know the shop', async () => {
    agent.answer('POST /assistants/search', { detail: 'busy' }, 429);
    expect(await post('assistants/search', {})).toEqual({ status: 429, body: { detail: 'busy' } });
    agent.answer('POST /assistants/search', { detail: 'invalid actor token' }, 401);
    expect(await post('assistants/search', {})).toMatchObject({
      status: 503,
      body: { reason: 'AGENT_REFUSED_SHOP' },
    });
  });

  it('gives the events of a run as they come, and lets go when the browser leaves', async () => {
    const { port } = bed.app.getHttpServer().address() as AddressInfo;
    const first = await new Promise<string>((resolve, reject) => {
      const browser = get(
        `http://127.0.0.1:${port}/api/v1/admin/agent/server/threads/${T}/runs/r1/stream`,
        { headers: signedInAs(ADMIN) },
        (response) => {
          expect(response.headers['content-type']).toBe('text/event-stream');
          response.once('data', (chunk: Buffer) => {
            resolve(chunk.toString());
            browser.destroy();
          });
        },
      );
      browser.on('error', reject);
    });
    expect(first).toContain('event: metadata');
    await vi.waitFor(() => {
      expect(agent.closedStreams()).toBe(1);
    });
  });
});

describe('a run', () => {
  it('can be started only for the monitor, and a browser never names a thread', async () => {
    expect((await post('runs', { assistant_id: 'monitor', input: { x: 1 } })).status).toBe(200);
    expect(agent.received[0]!.body).toEqual({ assistant_id: 'monitor', input: {} });
    expect((await post('runs', { assistant_id: 'improvement' })).status).toBe(403);
    await post('threads', { thread_id: 'mine', if_exists: 'do_nothing', metadata: { a: 1 } });
    expect(agent.received[1]!.body).toEqual({ metadata: { a: 1 } });
  });

  it('takes messages for the assistant and a request for a text, never a grant', async () => {
    const message = { type: 'human', content: 'Doanh thu hôm qua?' };
    const chat = { messages: [message], approval_grants: { x: 'forged' } };
    await post(RUNS, { assistant_id: 'assistant', input: chat });
    expect(forwarded()).toEqual({ assistant_id: 'assistant', input: { messages: [message] } });
    agent.reset();
    await post(RUNS, { assistant_id: 'marketing_copy', input: { request: { a: 1 }, other: 2 }, config: {} });
    expect(forwarded()).toEqual({ assistant_id: 'marketing_copy', input: { request: { a: 1 } } });
    agent.reset();
    for (const body of [
      { assistant_id: 'improvement', input: { stage: 'acting' } },
      { assistant_id: 'improvement', command: { resume: { type: 'approve' }, goto: 'act' } },
      { assistant_id: 'assistant', command: { resume: { decisions: [] }, update: { approval_grants: { x: 'y' } } } },
      { assistant_id: 'collect', input: {} },
    ])
      expect((await post(RUNS, body)).status).toBe(403);
    expect(forwarded()).toBeUndefined();
  });
});

describe('an answer to a proposal', () => {
  const decide = (resume: object, admin?: Admin) =>
    post(RUNS, { assistant_id: 'improvement', command: { resume } }, admin);
  const answer = () => (forwarded() as { command: { resume: { grant?: string } } } | undefined)?.command.resume;
  beforeEach(() => waitFor({ values: {}, tasks: [{ id: 't', interrupts: [{ id: 'i', value: PROPOSAL }] }] }));

  it('carries a grant of the signed-in admin that the Agent API accepts once, for this request', async () => {
    expect((await decide({ type: 'approve', approver: 'x', grant: 'forged' })).status).toBe(200);
    expect(answer()).toMatchObject({ type: 'approve', option_id: 'task', args: {}, approver: '7' });
    expect(forwarded()).toMatchObject({ on_disconnect: 'continue' });
    const grant = answer()!.grant!;
    const claims = await claimsOf(grant);
    expect(claims).toMatchObject({ typ: 'approval', sub: '7', thread_id: T, option_id: 'task' });
    expect(claims.exp! - claims.iat!).toBe(24 * 3600);
    const headers = {
      'X-Agent-Approval': grant,
      'X-Agent-Context': JSON.stringify({ thread_id: T, action_id: 'task-1' }),
    };
    const key = task.idempotency_key;
    expect((await bed.call('tasks', { body: { ...task.body, title: 'Khác' }, key, headers })).status).toBe(403);
    expect((await bed.call('tasks', { body: task.body, key, headers })).status).toBe(200);
    expect(await bed.action(key)).toMatchObject({ approvalMode: 'grant', approverUserId: 7 });
  });

  it('signs what was edited, and only what may be edited', async () => {
    await decide({ type: 'edit', option_id: 'task', args: { due_in_days: 5 } });
    expect(answer()).toMatchObject({ args: { due_in_days: 5 } });
    expect(decodeJwt(answer()!.grant!).actions).toEqual([
      expect.objectContaining({ body_hash: requestHash('tasks', { ...task.body, due_in_days: 5 }) }),
    ]);
    agent.received.length = 0;
    for (const args of [{ assignee_role: 'x' }, { due_in_days: '5' }, undefined])
      expect((await decide({ type: 'edit', option_id: 'task', args })).status).toBe(400);
    expect((await decide({ type: 'approve', option_id: 'nope' })).status).toBe(400);
    expect((await decide({ type: 'expire' })).status).toBe(400);
    expect(answer()).toBeUndefined();
  });

  it('needs no grant to refuse, to answer or to do nothing', async () => {
    await decide({ type: 'reject', note: ' Chưa ' });
    expect(answer()).toEqual({ type: 'reject', approver: '7', note: 'Chưa' });
    agent.received.length = 0;
    await decide({ type: 'approve', option_id: 'do_nothing' });
    expect(answer()).toEqual({ type: 'approve', approver: '7', option_id: 'do_nothing', args: {} });
  });

  it('is too late when nothing waits', async () => {
    waitFor({ values: {}, tasks: [] });
    expect(await decide({ type: 'approve' })).toMatchObject({ status: 409, body: { reason: 'NOTHING_TO_DECIDE' } });
  });

  describe('of high risk', () => {
    const approve = { type: 'approve', option_id: 'ads', confirm_total_vnd: 1_400_000 };
    const fresh = { ...ADMIN, hasStepUp: true };

    it('needs the password again, the exact total and no edit', async () => {
      expect(await decide(approve)).toMatchObject({ status: 403, body: { reason: 'STEP_UP_REQUIRED' } });
      for (const total of [140_000, undefined])
        expect(await decide({ ...approve, confirm_total_vnd: total }, fresh)).toMatchObject({
          status: 400,
          body: { reason: 'TOTAL_NOT_CONFIRMED' },
        });
      const edit = { ...approve, type: 'edit', args: { daily_budget_vnd: 100_000 } };
      expect(await decide(edit, fresh)).toMatchObject({ status: 400, body: { reason: 'HIGH_RISK_NOT_EDITABLE' } });
      expect(answer()).toBeUndefined();
      expect((await decide(approve, fresh)).status).toBe(200);
      expect(answer()!.grant).toBeDefined();
      expect(await bed.select('SELECT severity FROM notifications.admin_notification')).toEqual([
        { severity: 'warning' },
      ]);
    });

    it('needs two different admins when the owner wants it', async () => {
      await bed.saveSetting('approvals.high.two_person', true);
      for (let time = 0; time < 2; time++)
        expect(await decide(approve, fresh)).toMatchObject({ status: 409, body: { reason: 'SECOND_ADMIN_REQUIRED' } });
      expect(answer()).toBeUndefined();
      expect((await decide(approve, { ...fresh, userId: 8 })).status).toBe(200);
      expect(answer()).toMatchObject({ approver: '8' });
    });

    it('counts the first admin only for the very same requests', async () => {
      await bed.saveSetting('approvals.high.two_person', true);
      await decide(approve, fresh);
      const other = { ...ad, body: { ...ad.body, daily_budget_vnd: 900_000 } };
      const options = [{ ...PROPOSAL.options[1], actions: [other] }];
      waitFor({ tasks: [{ interrupts: [{ value: { ...PROPOSAL, options } }] }] });
      expect((await decide(approve, { ...fresh, userId: 8 })).status).toBe(409);
    });
  });
});

describe('an answer to the copilot', () => {
  const decide = (...decisions: object[]) =>
    post(RUNS, { assistant_id: 'assistant', command: { resume: { decisions } } });
  const command = () =>
    (forwarded() as { command: { resume: unknown; update?: { approval_grants: Record<string, string> } } } | undefined)
      ?.command;
  beforeEach(() => waitFor(COPILOT));

  it('grants each approved write of the shop, and nothing else', async () => {
    expect((await decide({ type: 'approve' }, { type: 'approve' })).status).toBe(200);
    expect(command()!.resume).toEqual({ decisions: [{ type: 'approve' }, { type: 'approve' }] });
    // What was approved is done even when the page is closed right after.
    expect(forwarded()).toMatchObject({ on_disconnect: 'continue' });
    const grants = command()!.update!.approval_grants;
    expect(Object.keys(grants)).toEqual(['call-b']);
    const claims = await claimsOf(grants['call-b']!);
    expect(claims).toMatchObject({ sub: '7', thread_id: T, tool_call_ids: ['call-b'] });
    expect(claims.actions).toEqual([
      {
        action_id: 'call-b',
        endpoint: 'pricing/discounts',
        idempotency_key: `${T}:call-b`,
        body_hash: requestHash('pricing/discounts', discount),
      },
    ]);
  });

  it('signs an edited write', async () => {
    await decide({ type: 'edit', args: { percent: 15 } }, { type: 'reject', note: 'Không' });
    const edited = { ...discount, percent: 15 };
    expect(command()!.resume).toEqual({
      decisions: [
        { type: 'edit', edited_action: { name: 'apply_discount', args: edited } },
        { type: 'reject', message: 'Không' },
      ],
    });
    expect(decodeJwt(command()!.update!.approval_grants['call-b']!).actions).toEqual([
      expect.objectContaining({ body_hash: requestHash('pricing/discounts', edited) }),
    ]);
  });

  it('refuses other edits, other answers, and a wrong number of them', async () => {
    const yes = { type: 'approve' };
    expect((await decide({ type: 'edit', args: { skus: ['X'] } }, yes)).status).toBe(400);
    expect((await decide(yes, { type: 'edit', args: { content: 'x' } })).status).toBe(400);
    expect((await decide({ type: 'respond', message: 'ok' }, yes)).status).toBe(400);
    expect((await decide(yes)).status).toBe(400);
    expect((await decide(yes, yes, yes)).status).toBe(400);
    expect(command()).toBeUndefined();
  });

  it('is too late when the calls are other ones', async () => {
    waitFor({ ...COPILOT, values: { messages: [] } });
    expect(await decide({ type: 'reject' }, { type: 'reject' })).toMatchObject({ status: 409 });
    waitFor({ values: {}, tasks: [] });
    expect(await decide({ type: 'approve' })).toMatchObject({ status: 409, body: { reason: 'NOTHING_TO_DECIDE' } });
  });
});
