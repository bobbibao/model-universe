import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SETTING_DEFAULTS, type SettingKey } from '#modules/operations/agent-gateway/domain/settings/saved-setting.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { type GatewayTestbed, startGateway } from '../gateway-testbed.js';

const URL = '/api/v1/admin/agent';
let bed: GatewayTestbed;
beforeAll(async () => {
  bed = await startGateway();
});
afterAll(() => bed.app.close());
beforeEach(async () => {
  await bed.reset();
  await bed.sequelize.query('TRUNCATE agent_gateway.agent_setting');
});

interface ISettings {
  readonly settings: readonly { readonly key: string; readonly value: unknown; readonly version: number }[];
  readonly targets: object | null;
  readonly history: readonly object[];
}
const read = async () => (await bed.http().get(`${URL}/settings`).set(bed.admin)).body as ISettings;
const entry = async (key: SettingKey) => (await read()).settings.find((setting) => setting.key === key)!;
const put = async (body: object) => {
  const { status, body: answer } = await bed.http().put(`${URL}/settings`).set(bed.admin).send(body);
  return { status, body: answer as { reason?: string; details?: { path: string; message: string }[] } };
};
const change = async (key: SettingKey, value: unknown, extra: object = {}) =>
  put({ change: { key, value }, expectedVersion: (await entry(key)).version, ...extra });
const modes = async () => (await entry('autonomy')).value as Record<string, string>;
const setMode = async (capability: string, mode: string, extra: object = {}) =>
  change('autonomy', { ...(await modes()), [capability]: mode }, extra);

describe('the settings of the agent', () => {
  it('start with the defaults, and only an admin sees them', async () => {
    const { settings, targets, history } = await read();
    expect(Object.fromEntries(settings.map(({ key, value }) => [key, value]))).toEqual(SETTING_DEFAULTS);
    expect(settings.every(({ version }) => version === 0)).toBe(true);
    expect(targets).toMatchObject({ revenueTargetSource: 'none', monthlyAdCapVnd: 0 });
    expect(history).toEqual([]);
    const staff = signedInAs({ userId: 1, role: 'STAFF' });
    expect((await bed.http().get(`${URL}/settings`).set(staff)).status).toBe(403);
  });

  it('are kept as the agent reads them, with who changed them and why', async () => {
    const goal = { revenue_target_vnd: 800_000_000, margin_floor_pct: 18, max_spend_ratio_pct: 6 };
    expect((await change('growth.goal', goal, { reason: ' Cuối năm ' })).status).toBe(204);
    expect(await bed.select(`SELECT value, version FROM analytics.agent_settings WHERE key = 'growth.goal'`)).toEqual([
      { value: goal, version: 1 },
    ]);
    const { targets, history } = await read();
    expect(targets).toMatchObject({ revenueTargetVnd: 800_000_000, revenueTargetSource: 'owner' });
    expect(history).toEqual([
      expect.objectContaining({
        key: 'growth.goal',
        oldValue: SETTING_DEFAULTS['growth.goal'],
        newValue: goal,
        version: 1,
        changedByUserId: 9,
        reason: 'Cuối năm',
      }),
    ]);
  });

  it('are saved by one of 15 people who change the same version at once, also the first time', async () => {
    for (const expectedVersion of [0, 1]) {
      const answers = await Promise.all(
        Array.from({ length: 15 }, () => put({ change: { key: 'growth.enabled', value: false }, expectedVersion })),
      );
      expect(answers.filter(({ status }) => status === 204)).toHaveLength(1);
      expect(answers.filter(({ status }) => status === 409)).toHaveLength(14);
    }
    expect((await read()).history).toHaveLength(2);
  });

  it('refuse a value that makes no sense', async () => {
    const caps = { monthly_ad_cap_vnd: 1_000_000, per_campaign_vnd: 3_000_000, per_day_vnd: 5_000_000 };
    const refused = await change('growth.caps', caps);
    expect(refused.status).toBe(400);
    expect(refused.body.details).toHaveLength(2);
    expect((await change('autonomy', { promotion: 'always' })).status).toBe(400);
    expect((await change('growth.enabled', 'yes')).status).toBe(400);
    expect((await change('market.trend_keywords', [{ keyword: 'Gundam' }, { keyword: 'gundam' }])).status).toBe(400);
    expect((await put({ change: { key: 'no.such.key', value: 1 }, expectedVersion: 0 })).status).toBe(400);
  });
});

describe('more freedom for the agent', () => {
  let measured = 0;
  const measure = (verdict: string) =>
    bed.call('marketing/outcomes', {
      body: {
        thread_id: randomUUID(),
        capability: 'promotion',
        verdict,
        measured_at: new Date(Date.now() - (1000 - measured++) * 1000).toISOString(),
      },
    });

  it('waits for the brand guide, whoever insists', async () => {
    for (const extra of [{}, { isForced: true, reason: 'Thử ngay' }])
      expect(await setMode('facebook_post', 'ask', extra)).toMatchObject({
        status: 400,
        body: { reason: 'BRAND_NOT_APPROVED', details: [{ path: 'facebook_post' }] },
      });
    expect((await setMode('ops_tasks', 'auto_low')).status).toBe(204);
  });

  it('has to be earned, or the owner says why not', async () => {
    await bed.saveSetting('brand.approved', true);
    expect(await setMode('promotion', 'auto_low')).toMatchObject({ status: 400, body: { reason: 'NOT_EARNED_YET' } });
    expect((await setMode('promotion', 'auto_low', { isForced: true })).status).toBe(400);
    expect((await setMode('promotion', 'auto_low', { isForced: true, reason: 'Tôi chịu' })).status).toBe(204);
    expect((await read()).history[0]).toMatchObject({ reason: '[force] Tôi chịu', changedByUserId: 9 });
    expect((await setMode('promotion', 'ask')).status).toBe(204);
  });

  it('is given for ten outcomes of which six were not negative, and taken back after two bad ones', async () => {
    await bed.saveSetting('brand.approved', true);
    for (const verdict of ['positive', 'negative', 'positive', 'inconclusive', 'positive']) await measure(verdict);
    expect((await setMode('promotion', 'auto_low')).status).toBe(400);
    for (const verdict of ['negative', 'positive', 'negative', 'positive', 'negative']) await measure(verdict);
    expect((await setMode('promotion', 'auto_low')).status).toBe(204);
    await measure('negative');
    expect((await modes()).promotion).toBe('ask');
    expect((await read()).history[0]).toMatchObject({ changedByUserId: null });
  });

  it('is not given within 30 days after the guard stopped something of that kind', async () => {
    await bed.saveSetting('brand.approved', true);
    for (let count = 0; count < 10; count++) await measure('positive');
    const stopped = (createdAt: Date) =>
      insertRow(bed.sequelize, 'agent_gateway.agent_action', {
        idempotency_key: randomUUID(),
        endpoint: 'promotions/x/end',
        request_hash: '-',
        response_body: '{}',
        write_class: 'protective',
        action_id: 'guard-negative_promotion',
        created_at: createdAt,
        updated_at: createdAt,
      });
    await stopped(new Date(Date.now() - 31 * 86_400_000));
    expect((await setMode('promotion', 'auto_low')).status).toBe(204);
    await setMode('promotion', 'ask');
    await stopped(new Date());
    expect(await setMode('promotion', 'auto_low')).toMatchObject({
      status: 400,
      body: { details: [{ path: 'promotion', message: '1 incidents in 30 days' }] },
    });
  });
});

describe('the tasks of the agent', () => {
  const list = async (query = '') =>
    (await bed.http().get(`${URL}/tasks${query}`).set(bed.admin)).body as { items: object[]; total: number };
  const setStatus = async (id: number, status: string) =>
    (await bed.http().put(`${URL}/tasks/${id}/status`).set(bed.admin).send({ status })).status;

  it('are finished and opened again by people, but not after the agent took them back', async () => {
    await bed.approved('tasks', { title: 'Kiểm kho', assignee_role: 'warehouse' }, 'a');
    await bed.approved('tasks', { title: 'Chụp ảnh', assignee_role: 'merchandiser' }, 'b');
    const { items } = (await list()) as { items: { id: number; title: string }[] };
    expect(items.map(({ title }) => title)).toEqual(['Chụp ảnh', 'Kiểm kho']);
    const [photos, stock] = [items[0]!.id, items[1]!.id];
    expect(await setStatus(photos, 'DONE')).toBe(204);
    expect(await list()).toMatchObject({ items: [{ id: stock }, { id: photos, status: 'DONE' }], total: 2 });
    expect(await list('?status=DONE')).toMatchObject({ items: [{ id: photos }], total: 1 });
    expect(await setStatus(photos, 'OPEN')).toBe(204);
    expect(await setStatus(photos, 'CANCELLED')).toBe(400);
    await bed.call('actions/a/revert');
    expect(await setStatus(stock, 'DONE')).toBe(409);
    expect(await setStatus(999_999, 'DONE')).toBe(404);
  });
});
