import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AgentGatewayFacade } from '#modules/operations/agent-gateway/index.js';
import { startAgentServer } from '#test/fakes/fake-agent-server.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const LEARN = 'POST /runs/wait';
const AN = 601;
const BINH = 602;
const ADMIN = signedInAs({ userId: 9, role: 'ADMIN' });
const SETTINGS = '/api/v1/admin/agent/settings';
const MEMORY = '/api/v1/assistant/memory';

interface IMemory {
  readonly used: readonly string[];
  readonly facts: readonly { readonly id: number; readonly text: string }[];
}
interface ISentRun {
  readonly input: { readonly request: Readonly<Record<string, unknown>> };
}

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let agent: Awaited<ReturnType<typeof startAgentServer>>;
beforeAll(async () => {
  agent = await startAgentServer();
  process.env.AGENT_SERVER_URL = agent.url;
  process.env.AGENT_ACTOR_SECRET = 'the actor secret of this test, long enough';
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(`
    INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
    SELECT id, id || '@example.com', 'x', 'An', 'Nguyễn', now(), now() FROM generate_series(${AN}, ${BINH}) id`);
});
afterAll(async () => {
  await app.close();
  agent.close();
});
beforeEach(async () => {
  agent.reset();
  await sequelize.query(
    'TRUNCATE agent_gateway.agent_setting, agent_gateway.customer_fact, agent_gateway.customer_turn, agent_gateway.assistant_spending',
  );
});

const http = () => request(app.getHttpServer());
const as = (userId: number) => signedInAs({ userId, role: 'USER' });
const memoryOf = async (userId: number) => (await http().get(MEMORY).set(as(userId)).expect(200)).body as IMemory;
const textsOf = async (userId: number) => (await memoryOf(userId)).facts.map(({ text }) => text);
const say = async (userId: number | null, message: string, decision: object = {}) => {
  const answer = { reads: [], actions: [], answer: 'Vâng ạ.', ...decision };
  agent.run({ event: 'updates', data: { plan: { decision: answer } } });
  await http()
    .post('/api/v1/assistant/chat')
    .set(userId === null ? {} : as(userId))
    .send({ message })
    .expect(200);
  return (agent.received.at(-1)!.body as ISentRun).input.request;
};
const fact = (text: string, learnedAt = new Date().toISOString()) => ({
  kind: 'interest',
  text,
  quote: text,
  learnedAt,
});
const learn = async (...facts: object[]) => {
  agent.answer(LEARN, { facts, costVnd: 5 });
  await app.get(AgentGatewayFacade).learnFromCustomers();
};
const learnRequests = () =>
  agent.received.filter(({ route }) => route === LEARN).map(({ body }) => (body as ISentRun).input.request);
const countTurns = async () =>
  (await sequelize.query('SELECT id FROM agent_gateway.customer_turn', { type: QueryTypes.SELECT })).length;
const setMemory = async (change: object) => {
  const { settings } = (await http().get(SETTINGS).set(ADMIN)).body as {
    settings: { key: string; version: number; value: { categories: object } }[];
  };
  const { value, version } = settings.find(({ key }) => key === 'assistant.memory')!;
  const wish = { change: { key: 'assistant.memory', value: { ...value, ...change } }, expectedVersion: version };
  await http().put(SETTINGS).set(ADMIN).send(wish).expect(204);
};
const categories = async (change: object) => {
  const { settings } = (await http().get(SETTINGS).set(ADMIN)).body as {
    settings: { key: string; value: { categories: object } }[];
  };
  return { ...settings.find(({ key }) => key === 'assistant.memory')!.value.categories, ...change };
};

describe('what customers tell the assistant about themselves', () => {
  it('is learned after the reply, reaches the next answer of that customer only, and the words are dropped', async () => {
    await say(AN, 'Mình thích dòng RG');
    await say(AN, 'Có mẫu nào mới?');
    await say(BINH, 'Mình thích dòng MG');
    agent.answer(LEARN, { facts: [fact('Thích dòng RG')], costVnd: 5 });
    await app.get(AgentGatewayFacade).learnFromCustomers();

    expect(learnRequests()).toHaveLength(2);
    expect(learnRequests()[0]).toMatchObject({
      messages: [
        { role: 'user', text: 'Mình thích dòng RG' },
        { role: 'assistant', text: 'Vâng ạ.' },
        { role: 'user', text: 'Có mẫu nào mới?' },
        { role: 'assistant', text: 'Vâng ạ.' },
      ],
      known: [],
      memory: { enabled: true, categories: { preferences: true } },
    });
    expect(await countTurns()).toBe(0);
    expect(await textsOf(AN)).toEqual(['Thích dòng RG']);
    expect(await say(AN, 'Gợi ý cho mình')).toMatchObject({ profile: { preferences: [{ text: 'Thích dòng RG' }] } });
    expect((await http().get(SETTINGS).set(ADMIN)).body as object).toMatchObject({ assistantSpentTodayVnd: 10 });
  });

  it('is only kept for people with an account, and not for an answer without a model', async () => {
    expect(await say(null, 'Mình thích dòng PG')).not.toHaveProperty('profile');
    await say(AN, 'Xin chào', { tier: 'code' });
    expect(await countTurns()).toBe(0);
  });

  it('changes with what they say later', async () => {
    await say(AN, 'Mình thích RG và HG');
    await learn(fact('Thích RG'), fact('Thích HG'));
    await say(AN, 'Mình không thích HG nữa');
    await learn(fact('Thích RG'), fact('Thích MG'));
    expect(learnRequests().at(-1)).toMatchObject({
      known: expect.arrayContaining([{ ...fact('Thích HG'), learnedAt: expect.any(String) as unknown }]) as unknown,
    });
    expect((await textsOf(AN)).toSorted()).toEqual(['Thích MG', 'Thích RG']);
  });

  it('waits while the agent does not answer, but not for long', async () => {
    await say(AN, 'Mình thích dòng RG');
    agent.answer(LEARN, { error: 'busy' }, 503);
    await app.get(AgentGatewayFacade).learnFromCustomers();
    expect(await countTurns()).toBe(1);
    await sequelize.query(`UPDATE agent_gateway.customer_turn SET created_at = now() - interval '16 minutes'`);
    await learn(fact('Thích dòng RG'));
    expect(await countTurns()).toBe(0);
    expect(await textsOf(AN)).toEqual([]);
  });
});

describe('a customer', () => {
  it('sees and deletes what is remembered, and nobody else does', async () => {
    await say(AN, 'Mình thích RG và HG');
    await learn(fact('Thích RG'), fact('Thích HG'));
    const { facts, used } = await memoryOf(AN);
    expect(used).toContain('orders');
    await http().get(MEMORY).expect(401);
    expect(await textsOf(BINH)).toEqual([]);
    await http().delete(`${MEMORY}/${facts[0]!.id}`).set(as(BINH)).expect(404);
    await http().delete(`${MEMORY}/${facts[0]!.id}`).set(as(AN)).expect(204);
    expect(await textsOf(AN)).toEqual([facts[1]!.text]);

    await say(AN, 'Mình thích PG');
    await http().delete(MEMORY).set(as(BINH)).expect(204);
    expect(await textsOf(AN)).toHaveLength(1);
    await http().delete(MEMORY).set(as(AN)).expect(204);
    expect(await textsOf(AN)).toEqual([]);
    expect(await countTurns()).toBe(0);
  });

  it('who deletes everything while the worker learns gets nothing back', async () => {
    await say(AN, 'Mình thích RG');
    const held = agent.hold(LEARN, { facts: [fact('Thích RG')], costVnd: 5 });
    const learning = app.get(AgentGatewayFacade).learnFromCustomers();
    await held.asked;
    await http().delete(MEMORY).set(as(AN)).expect(204);
    held.release();
    await learning;
    expect(await textsOf(AN)).toEqual([]);
  });
});

describe('the settings of an admin', () => {
  it('switch it off: nothing is read, sent or learned, and what was said is dropped', async () => {
    await say(AN, 'Mình thích RG');
    await setMemory({ enabled: false });
    await learn(fact('Thích RG'));
    expect(learnRequests()).toEqual([]);
    expect(await countTurns()).toBe(0);
    expect(await say(AN, 'Còn mẫu nào?')).not.toHaveProperty('profile');
    expect(await countTurns()).toBe(0);
    expect((await memoryOf(AN)).used).toEqual([]);
  });

  it('leave out one kind of data', async () => {
    await setMemory({ categories: await categories({ orders: false, preferences: false }) });
    const { profile } = await say(AN, 'Mình thích RG');
    expect(profile).not.toHaveProperty('orders');
    expect(profile).not.toHaveProperty('preferences');
    expect(profile).toHaveProperty('wishlist');
    expect(await countTurns()).toBe(0);
  });

  it('delete what is older than the days they set, also while the memory is off', async () => {
    const add = (text: string, days: number) =>
      insertRow(sequelize, 'agent_gateway.customer_fact', {
        ...{ user_id: AN, kind: 'interest', text, quote: text },
        learned_at: new Date(Date.now() - days * 86_400_000),
      });
    await add('Cũ', 31);
    await add('Mới', 29);
    await app.get(AgentGatewayFacade).pruneCustomerMemory();
    expect(await textsOf(AN)).toEqual(['Mới', 'Cũ']);
    await setMemory({ enabled: false, retention_days: 30 });
    await app.get(AgentGatewayFacade).pruneCustomerMemory();
    expect(await textsOf(AN)).toEqual(['Mới']);
  });
});

it('the profile is the account of the customer who asks, without a name or a phone number', async () => {
  const id = await addProduct(sequelize, { name: 'RG Nu Gundam', stock: 3 });
  const now = new Date();
  const dates = { created_at: now, updated_at: now };
  const { id: orderId } = await addOrder(sequelize, [id], { user_id: AN });
  await addOrder(sequelize, [id], { user_id: AN, created_at: new Date(now.getTime() - 10 * 86_400_000) });
  await addOrder(sequelize, [id], { user_id: BINH });
  await insertRow(sequelize, 'engagement.wishlist_item', { user_id: AN, product_id: id, ...dates });
  const viewed = { user_id: AN, session_key: 's1', event_type: 'product_view', product_id: id, ...dates };
  await insertRow(sequelize, 'engagement.recommendation_event', viewed);
  const shipping = {
    recipientName: 'Trần Bình',
    phone: '0912345678',
    note: null,
    address: '1 Lê Lợi',
    ward: 'Bến Nghé',
  };
  await insertRow(sequelize, 'identity.customer_address', {
    ...{ user_id: AN, label: 'Nhà', request_key: 'k1', ...dates },
    shipping: JSON.stringify({ ...shipping, district: null, city: 'Hồ Chí Minh' }),
  });

  const { profile } = await say(AN, 'Gợi ý cho mình');
  expect(profile).toMatchObject({
    orders: [{ id: orderId, total: 1_000_000, items: ['RX-78-2'] }, {}],
    wishlist: ['RG Nu Gundam'],
    viewed: ['RG Nu Gundam'],
    addresses: ['1 Lê Lợi, Bến Nghé, Hồ Chí Minh'],
    habits: { grades: ['RG'], condition: 'new', daysBetweenOrders: 10 },
    ...{ points: 0, reviews: [], returns: [], preferences: [] },
  });
  expect(JSON.stringify(profile)).not.toMatch(/0912345678|Trần Bình/);
  expect((profile as { orders: unknown[] }).orders).toHaveLength(2);
});
