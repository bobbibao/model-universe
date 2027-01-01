import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { startAgentServer } from '#test/fakes/fake-agent-server.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { type GatewayTestbed, startGateway } from '../gateway-testbed.js';

const T = '1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d';
const URL = '/api/v1/admin/agent/proposals';
const ADMIN = { userId: 7, role: 'ADMIN' } as const;
const STAFF = { userId: 5, role: 'STAFF', scopes: ['ai'] } as const;

const actionOf = (id: string, endpoint: string, body: object, description: string) => ({
  ...{ action_id: id, type: id, endpoint, body, description, idempotency_key: `${T}:${id}`, editable_fields: [] },
});
const task = actionOf('task', 'tasks', { title: 'Kiểm kho' }, 'Giao việc kiểm kho');
const ad = actionOf('ad', 'marketing/ads', { ref: 'a-1', daily_budget_vnd: 200_000 }, 'Chạy quảng cáo 7 ngày');
const PROPOSAL = {
  ...{ type: 'proposal_review', summary: 'Hàng bán chậm', recommended_option_id: 'task', expires_at: null },
  options: [
    { option_id: 'task', title: 'Kiểm kho', rationale: 'Miễn phí', tier: 'low', total_vnd: 0, actions: [task] },
    { option_id: 'ads', title: 'Quảng cáo', rationale: 'Nhanh', tier: 'medium', total_vnd: 1_400_000, actions: [ad] },
    { option_id: 'more', title: 'Nhiều hơn', rationale: '', tier: 'high', total_vnd: 9_000_000, actions: [ad] },
    { option_id: 'risky', title: 'Đổi giá', rationale: '', tier: 'high', total_vnd: 0, actions: [task] },
  ],
};

let bed: GatewayTestbed;
let agent: Awaited<ReturnType<typeof startAgentServer>>;
beforeAll(async () => {
  agent = await startAgentServer();
  Object.assign(process.env, {
    AGENT_SERVER_URL: agent.url,
    AGENT_ACTOR_SECRET: 'the actor secret of this test, long',
  });
  bed = await startGateway();
});
afterAll(async () => {
  await bed.app.close();
  agent.close();
});
beforeEach(() => {
  agent.reset();
  agent.answer(`GET /threads/${T}/state`, { tasks: [{ interrupts: [{ value: PROPOSAL }] }] });
});

type Person = Parameters<typeof signedInAs>[0];
const read = (path = '', who: Person = ADMIN) => bed.http().get(`${URL}${path}`).set(signedInAs(who));
const decide = (body: object, who: Person = ADMIN) =>
  bed.http().post(`${URL}/${T}/decision`).set(signedInAs(who)).send(body);
const resumed = () => {
  const run = agent.received.find(({ route }) => route === `POST /threads/${T}/runs`)?.body;
  return (run as { assistant_id: string; command: { resume: Record<string, unknown> } } | undefined)?.command.resume;
};

it('lists what waits, and only asks the agent for proposals', async () => {
  const metadata = { graph: 'improvement', kind: 'slow_stock', title: 'Hàng bán chậm', severity: 'high' };
  agent.answer('POST /threads/search', [{ thread_id: T, updated_at: '2026-12-29T10:00:00.123456+00:00', metadata }]);
  expect((await read('', STAFF).expect(200)).body).toEqual([
    {
      ...{ threadId: T, title: 'Hàng bán chậm', kind: 'slow_stock', severity: 'high' },
      changedAt: '2026-12-29T10:00:00.123Z',
    },
  ]);
  expect(agent.received[0]!.body).toMatchObject({ metadata: { graph: 'improvement' }, status: 'interrupted' });
  agent.answer('POST /threads/search', { detail: 'broken' }, 500);
  expect((await read().expect(503)).body).toMatchObject({ reason: 'AGENT_UNAVAILABLE' });
});

it('shows what each option would do and cost, and nothing of another thread', async () => {
  const { body } = await read(`/${T}`, STAFF).expect(200);
  expect(body).toMatchObject({ threadId: T, summary: 'Hàng bán chậm', expiresAt: null });
  expect((body as { options: object[] }).options[1]).toEqual({
    ...{ optionId: 'ads', title: 'Quảng cáo', rationale: 'Nhanh', tier: 'medium', totalVnd: 1_400_000 },
    ...{ isRecommended: false, work: 'Chạy quảng cáo 7 ngày' },
    actions: [{ description: 'Chạy quảng cáo 7 ngày', endpoint: 'marketing/ads', body: ad.body }],
  });
  // Somebody talks with the copilot there.
  agent.answer(`GET /threads/${T}/state`, {
    values: { messages: [{ type: 'human', content: 'riêng tư' }] },
    tasks: [],
  });
  const other = await read(`/${T}`).expect(404);
  expect(other.text).not.toContain('riêng tư');
  await read('/..%2Fsearch').expect(400);
});

it('approves with a grant of the person, and leaves the work to the agent', async () => {
  await decide({ decision: 'approve', optionId: 'task' }).expect(204);
  expect(resumed()).toMatchObject({ type: 'approve', option_id: 'task', approver: '7', args: {} });
  expect(resumed()!.grant).toEqual(expect.any(String));
});

it('asks for the total of whatever costs something, and for more when it is of high risk', async () => {
  for (const confirmTotalVnd of [undefined, 1_000_000])
    expect((await decide({ decision: 'approve', optionId: 'ads', confirmTotalVnd }).expect(400)).body).toMatchObject({
      reason: 'TOTAL_NOT_CONFIRMED',
    });
  const more = { decision: 'approve', optionId: 'more', confirmTotalVnd: 9_000_000 };
  expect((await decide(more).expect(403)).body).toMatchObject({ reason: 'STEP_UP_REQUIRED' });
  // Of high risk without any cost: the total comes first, and with it a connected application asks for the code.
  const risky = { decision: 'approve', optionId: 'risky' };
  expect((await decide(risky).expect(400)).body).toMatchObject({ reason: 'TOTAL_NOT_CONFIRMED' });
  expect((await decide({ ...risky, confirmTotalVnd: 0 }).expect(403)).body).toMatchObject({
    reason: 'STEP_UP_REQUIRED',
  });
  expect((await decide({ ...more, optionId: 'none' }).expect(400)).body).toMatchObject({
    reason: 'TOTAL_NOT_CONFIRMED',
  });
  expect(resumed()).toBeUndefined();
  await decide({ decision: 'approve', optionId: 'ads', confirmTotalVnd: 1_400_000 }).expect(204);
  expect(resumed()).toMatchObject({ option_id: 'ads' });
});

it('refuses or answers without a grant, and staff do neither', async () => {
  await decide({ decision: 'reject' }, STAFF).expect(403);
  await decide({ decision: 'answer' }).expect(400);
  expect(resumed()).toBeUndefined();
  await decide({ decision: 'answer', note: 'Ít hơn thôi' }).expect(204);
  expect(resumed()).toEqual({ type: 'respond', approver: '7', note: 'Ít hơn thôi' });
  agent.received.length = 0;
  await decide({ decision: 'reject', note: 'Chưa' }).expect(204);
  expect(resumed()).toEqual({ type: 'reject', approver: '7', note: 'Chưa' });
});

it('shows what the agent learned from finished proposals, and only that part of its memory', async () => {
  const cases = '/api/v1/admin/agent/cases';
  const value = {
    ...{ kind: 'dead_stock', outcome: 'measured', verdict: 'positive', strategy: 'discount', thread_id: T },
    ...{ text: 'result: positive; Bán thêm 4', lessons: ['Giảm 10% là đủ'] },
    closed_at: '2026-12-29T10:00:00.123456+00:00',
  };
  const item = { namespace: ['cases', 'dead_stock'], key: T, updated_at: '2026-12-30T10:00:00+00:00' };
  agent.answer('POST /store/items/search', {
    items: [
      { ...item, value },
      { ...item, key: 'old', value: {} },
    ],
  });
  const { body } = await bed.http().get(cases).query({ q: 'tồn lâu' }).set(signedInAs(STAFF)).expect(200);
  expect(body).toEqual([
    {
      ...{ threadId: T, kind: 'dead_stock', outcome: 'measured', verdict: 'positive' },
      ...{ story: 'result: positive; Bán thêm 4', lessons: ['Giảm 10% là đủ'], closedAt: '2026-12-29T10:00:00.123Z' },
    },
    {
      ...{ threadId: 'old', kind: null, outcome: null, verdict: null, story: '', lessons: [] },
      closedAt: '2026-12-30T10:00:00.000Z',
    },
  ]);
  expect(agent.received[0]!.body).toEqual({ namespace_prefix: ['cases'], limit: 20, query: 'tồn lâu' });
  await bed.http().get(cases).query({ limit: 51 }).set(signedInAs(ADMIN)).expect(400);
  await bed
    .http()
    .get(cases)
    .set(signedInAs({ userId: 1, role: 'STAFF' }))
    .expect(403);
  await bed.http().get(cases).expect(401);
});
