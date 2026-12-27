import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AgentGatewayFacade } from '#modules/operations/agent-gateway/index.js';
import { startAgentServer } from '#test/fakes/fake-agent-server.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const ADMIN = signedInAs({ userId: 9, role: 'ADMIN' });
const STAFF = signedInAs({ userId: 8, role: 'STAFF' });
const CUSTOMER = signedInAs({ userId: 5, role: 'USER' });
const URL = '/api/v1/admin/agent/assistant';
const GRAPH = 'POST /runs/wait';

let app: Awaited<ReturnType<typeof startApi>>;
let agent: Awaited<ReturnType<typeof startAgentServer>>;
let sequelize: Sequelize;
beforeAll(async () => {
  agent = await startAgentServer();
  process.env.AGENT_SERVER_URL = agent.url;
  process.env.AGENT_ACTOR_SECRET = 'the actor secret of this test, long enough';
  app = await startApi();
  app.useLogger(false);
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, role, is_active, created_at, updated_at)
     VALUES (5, 'khach@test.example', '-', 'Lan', 'Trần', 'USER', true, now(), now()),
            (9, 'admin@test.example', '-', 'Bảo', 'Lê', 'ADMIN', true, now(), now())`,
  );
});
afterAll(async () => {
  await app.close();
  agent.close();
});
beforeEach(async () => {
  agent.reset();
  await sequelize.query(
    'TRUNCATE agent_gateway.agent_setting, agent_gateway.assistant_spending, agent_gateway.assistant_answer',
  );
});

const http = () => request(app.getHttpServer());
const answers = (decision: object, costVnd = 0) =>
  agent.run(
    { event: 'custom', data: { type: 'answer', delta: 'Chào' } },
    {
      event: 'updates',
      data: { plan: { decision: { reads: [], actions: [], answer: 'Chào bạn.', ...decision }, costVnd } },
    },
  );
const ask = async (message: string, before?: string) => {
  const history =
    before === undefined
      ? []
      : [
          { role: 'user', text: before },
          { role: 'assistant', text: 'Chào bạn.' },
        ];
  await http().post('/api/v1/assistant/chat').set(CUSTOMER).send({ message, history }).expect(200);
};
const rows = () =>
  sequelize.query<Record<string, unknown>>('SELECT * FROM agent_gateway.assistant_answer ORDER BY id', {
    type: QueryTypes.SELECT,
  });
const learnOn = () =>
  http()
    .put('/api/v1/admin/agent/settings')
    .set(ADMIN)
    .send({ change: { key: 'assistant.reflexes', value: true }, expectedVersion: 0 })
    .expect(204);
/** What the graph of the learned answers was asked. */
const jobs = () =>
  agent.received
    .filter(({ route }) => route === GRAPH)
    .map(({ body }) => body as { assistant_id: string; input: { request: object } })
    .filter(({ assistant_id: graph }) => graph === 'customer_reflexes')
    .map(({ input }) => input.request);

describe('the overview of the shopping assistant', () => {
  it('counts who answered, how fast and how dear, and keeps nothing of what was said', async () => {
    answers({ tier: 'fast', turnId: 't-1' }, 30);
    await ask('Đơn MU12 bí mật của tôi đâu?');
    answers({ tier: 'code' });
    await ask('Chào shop');
    answers({ tier: 'large', handoff: true }, 70);
    await ask('Cho tôi gặp nhân viên');
    agent.run({ event: 'error', data: {} });
    await ask('Câu này hỏng');

    const { body } = await http().get(`${URL}/overview?days=30`).set(ADMIN).expect(200);
    const overview = body as { tiers: { tier: string }[]; firstWordMs: { median: number; p95: number } };
    expect(overview).toMatchObject({ days: 30, spentTodayVnd: 100, spentThisMonthVnd: 100, handoffCount: 1 });
    expect(overview.tiers.toSorted((a, b) => a.tier.localeCompare(b.tier))).toEqual([
      ...[
        { tier: 'code', count: 1 },
        { tier: 'failed', count: 1 },
      ],
      ...[
        { tier: 'fast', count: 1 },
        { tier: 'large', count: 1 },
      ],
    ]);
    expect(overview.firstWordMs.p95).toBeGreaterThanOrEqual(overview.firstWordMs.median);
    const kept = JSON.stringify(await rows());
    for (const word of ['bí mật', 'MU12', 'nhân viên', 'Chào', '"5"']) expect(kept).not.toContain(word);
  });

  it('is empty before the first answer, and adds up the days of this month only', async () => {
    await sequelize.query(
      `INSERT INTO agent_gateway.assistant_spending (day, spent_vnd, updated_at)
       SELECT day, vnd, now() FROM (VALUES
         (date_trunc('month', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 40),
         ((date_trunc('month', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '1 day')::date, 900)) AS spent (day, vnd)`,
    );
    const { body } = await http().get(`${URL}/overview`).set(ADMIN).expect(200);
    expect(body).toMatchObject({
      ...{ days: 7, spentThisMonthVnd: 40, tiers: [], handoffCount: 0, firstWordMs: null, totalMs: null },
    });
  });

  it('is for admins', async () => {
    for (const path of ['overview', 'reflexes']) {
      await http().get(`${URL}/${path}`).expect(401);
      await http().get(`${URL}/${path}`).set(CUSTOMER).expect(403);
      await http().get(`${URL}/${path}`).set(STAFF).expect(403);
    }
    await http().put(`${URL}/reflexes/r-1`).send({ isOn: false }).expect(401);
    await http().put(`${URL}/reflexes/r-1`).set(STAFF).send({ isOn: false }).expect(403);
    await http().get(`${URL}/overview?days=91`).set(ADMIN).expect(400);
  });
});

describe('the learned answers', () => {
  const REFLEX = {
    ...{ id: 'r-1', locale: 'vi', intent: 'orders', template: 'Đơn {order_id} đang {order_status}.' },
    ...{ examples: ['đơn # đâu'], embeddingModel: 'm', status: 'on', ownerOff: false },
    ...{ matches: 0, misses: 0, hits: 12, unhelped: 1, demotions: 0 },
  };

  it('are listed and switched one by one, which the audit log says', async () => {
    agent.answer(GRAPH, { result: { reflexes: [REFLEX] } });
    const { body } = await http().get(`${URL}/reflexes`).set(ADMIN).expect(200);
    expect(body).toEqual([
      expect.objectContaining({ id: 'r-1', isTaught: false, status: 'on', hits: 12, examples: ['đơn # đâu'] }),
    ]);
    agent.answer(GRAPH, { result: { reflex: { ...REFLEX, ownerOff: true } } });
    const switched = await http().put(`${URL}/reflexes/r-1`).set(ADMIN).send({ isOn: false }).expect(200);
    expect(switched.body).toMatchObject({ id: 'r-1', ownerOff: true });
    expect(jobs()).toEqual([{ do: 'list' }, { do: 'switch', id: 'r-1', on: false }]);
    const [entry] = await sequelize.query<{ entityId: string; actor: number }>(
      `SELECT entity_id AS "entityId", actor_user_id AS actor FROM audit.audit_event WHERE action = 'agent.switchReflex'`,
      { type: QueryTypes.SELECT },
    );
    expect(entry).toEqual({ entityId: 'r-1', actor: 9 });
    agent.answer(GRAPH, { result: { reflex: null } });
    await http().put(`${URL}/reflexes/gone`).set(ADMIN).send({ isOn: true }).expect(404);
  });

  it('show who wrote them, and only some of the many ways to ask of a taught one', async () => {
    const examples = Array.from({ length: 40 }, (_, index) => `cách hỏi ${index}`);
    agent.answer(GRAPH, { result: { reflexes: [{ ...REFLEX, id: 'taught-vi-cod', taught: true, examples }] } });
    const { body } = await http().get(`${URL}/reflexes`).set(ADMIN).expect(200);
    expect(body).toEqual([
      expect.objectContaining({ id: 'taught-vi-cod', isTaught: true, examples: examples.slice(0, 6) }),
    ]);
    agent.answer(GRAPH, { result: { reflex: { ...REFLEX, id: 'taught-vi-cod', taught: true, examples } } });
    await http().put(`${URL}/reflexes/taught-vi-cod`).set(ADMIN).send({ isOn: true }).expect(200);
  });

  it('are neither used nor learned until an admin allows it', async () => {
    const reflexesOf = () =>
      (agent.received.at(-1)?.body as { input: { request: { settings: object; visitor: string } } }).input.request;
    answers({ tier: 'fast' });
    await ask('Một');
    expect(reflexesOf().settings).toMatchObject({ reflexesEnabled: false });
    expect(reflexesOf().visitor).toMatch(/^[\da-f]{32}$/);
    agent.answer(GRAPH, { result: { learned: [] } });
    await app.get(AgentGatewayFacade).teachAssistant();
    expect(jobs()).toEqual([]);

    await learnOn();
    answers({ tier: 'fast' });
    await ask('Hai');
    expect(reflexesOf().settings).toMatchObject({ reflexesEnabled: true });
    await app.get(AgentGatewayFacade).teachAssistant();
    expect(jobs()).toEqual([{ do: 'learn' }]);
  });

  it('hear once whether the customer had to ask again', async () => {
    answers({ tier: 'reflex', turnId: 't-1' });
    await ask('Đơn MU12 của tôi đâu?');
    answers({ tier: 'fast', turnId: 't-2' });
    await ask('đơn mu12 của tôi đâu rồi', 'Đơn MU12 của tôi đâu?');
    answers({ tier: 'code' });
    await ask('Cảm ơn shop nhé', 'đơn mu12 của tôi đâu rồi');

    agent.answer(GRAPH, { result: { recorded: 2 } });
    await app.get(AgentGatewayFacade).tellOutcomes();
    await app.get(AgentGatewayFacade).tellOutcomes();
    expect(jobs()).toEqual([{ do: 'outcomes', outcomes: { 't-1': 'asked_again', 't-2': 'confirmed' } }]);
  });

  it('hear it later when the agent does not answer', async () => {
    answers({ tier: 'reflex', turnId: 't-1' });
    await ask('Một');
    answers({ tier: 'large', handoff: true });
    await ask('Cho gặp nhân viên', 'Một');
    agent.answer(GRAPH, {}, 500);
    await expect(app.get(AgentGatewayFacade).tellOutcomes()).rejects.toThrow('500');
    agent.answer(GRAPH, { result: { recorded: 1 } });
    await app.get(AgentGatewayFacade).tellOutcomes();
    expect(jobs().at(-1)).toEqual({ do: 'outcomes', outcomes: { 't-1': 'handed_off' } });
  });
});
