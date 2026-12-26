import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AssistantMeter } from '#modules/operations/agent-gateway/application/assistant/services/assistant.meter.js';
import { startAgentServer } from '#test/fakes/fake-agent-server.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const ADMIN = signedInAs({ userId: 9, role: 'ADMIN' });
const URL = '/api/v1/admin/agent/settings';
interface ISettings {
  readonly assistantSpentTodayVnd: number;
  readonly settings: readonly { readonly key: string; readonly version: number; readonly value: unknown }[];
}
interface IMemory {
  readonly enabled: boolean;
  readonly retention_days: number | null;
  readonly categories: Readonly<Record<string, boolean>>;
}

let app: Awaited<ReturnType<typeof startApi>>;
let agent: Awaited<ReturnType<typeof startAgentServer>>;
beforeAll(async () => {
  agent = await startAgentServer();
  process.env.AGENT_SERVER_URL = agent.url;
  process.env.AGENT_ACTOR_SECRET = 'the actor secret of this test, long enough';
  app = await startApi();
});
afterAll(async () => {
  await app.close();
  agent.close();
});
beforeEach(async () => {
  agent.reset();
  await app.get(Sequelize).query('TRUNCATE agent_gateway.agent_setting, agent_gateway.assistant_spending');
});

const http = () => request(app.getHttpServer());
const read = async () => (await http().get(URL).set(ADMIN).expect(200)).body as ISettings;
const entry = async (key: string) => (await read()).settings.find((setting) => setting.key === key)!;
const save = async (key: string, value: object) => {
  const { version } = await entry(key);
  return (await http().put(URL).set(ADMIN).send({ change: { key, value }, expectedVersion: version })).status;
};
let asked = 0;
const ask = async () => {
  // The answer of a guest is used again for the same question.
  await http()
    .post('/api/v1/assistant/chat')
    .send({ message: `Câu hỏi ${++asked}` })
    .expect(200);
  const { body } = agent.received.at(-1)!;
  return (body as { input: { request: { settings: object } } }).input.request.settings;
};
const decision = { reads: [], actions: [], answer: 'Chào bạn.' };
const costs = (routeVnd: number, planVnd: number) =>
  agent.run(
    { event: 'updates', data: { route: { costVnd: routeVnd } } },
    { event: 'updates', data: { plan: { decision, costVnd: planVnd } } },
  );
const countNotices = async () =>
  (
    await app
      .get(Sequelize)
      .query(`SELECT 1 FROM notifications.admin_notification WHERE dedupe_key LIKE 'assistant-budget:%'`, {
        type: QueryTypes.SELECT,
      })
  ).length;

describe('the settings of the customer assistant', () => {
  it('start without a limit, and go to the agent with every question', async () => {
    costs(1, 99);
    expect(await ask()).toEqual({
      memory: { enabled: true, retentionDays: null, categories: expect.objectContaining({ orders: true }) as unknown },
      reflexesEnabled: false,
      dailyBudgetVnd: null,
      spentTodayVnd: 0,
    });
    expect((await read()).assistantSpentTodayVnd).toBe(100);
    expect(await countNotices()).toBe(0);
  });

  it('count every answer, and tell the admins once when the limit is reached', async () => {
    expect(await save('assistant.budget', { daily_vnd: 1000 })).toBe(204);
    // At the same moment: none is lost in the total, and one of them reaches the limit.
    await Promise.all(Array.from({ length: 11 }, () => app.get(AssistantMeter).charge(100)));
    expect(await countNotices()).toBe(1);

    costs(0, 50);
    expect(await ask()).toMatchObject({ dailyBudgetVnd: 1000, spentTodayVnd: 1100 });
    expect((await read()).assistantSpentTodayVnd).toBe(1150);
    expect(await countNotices()).toBe(1);
  });

  it('count what an answer that failed cost', async () => {
    agent.run({ event: 'updates', data: { route: { costVnd: 7 } } }, { event: 'error', data: {} });
    await ask();
    expect((await read()).assistantSpentTodayVnd).toBe(7);
  });

  it('switch the memory off, and refuse a value the agent would not understand', async () => {
    const memory = (await entry('assistant.memory')).value as IMemory;
    const categories = { ...memory.categories, orders: false };
    expect(await save('assistant.memory', { enabled: false, retention_days: 90, categories })).toBe(204);
    costs(0, 0);
    expect(await ask()).toMatchObject({ memory: { enabled: false, retentionDays: 90, categories } });

    expect(await save('assistant.memory', { ...memory, categories: { ...categories, order: true } })).toBe(400);
    expect(await save('assistant.memory', { ...memory, categories: { orders: true } })).toBe(400);
    expect(await save('assistant.memory', { ...memory, retention_days: 0 })).toBe(400);
    expect(await save('assistant.budget', { daily_vnd: 0 })).toBe(400);
  });
});
