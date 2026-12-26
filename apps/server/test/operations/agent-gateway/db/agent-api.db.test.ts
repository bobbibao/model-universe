import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PlatformError } from '#modules/growth/marketing/domain/shared/platform.error.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { type GatewayTestbed, startGateway } from '../gateway-testbed.js';

const TASK = { title: 'Kiểm kho', assignee_role: 'warehouse' };

let bed: GatewayTestbed;
beforeAll(async () => {
  bed = await startGateway();
});
afterAll(() => bed.app.close());
beforeEach(() => bed.reset());

const countOf = async (table: string) => {
  const [row] = await bed.select<{ count: number }>(`SELECT count(*)::int AS count FROM ${table}`);
  return row!.count;
};
const taskCount = () => countOf('agent_gateway.agent_task');
const modes = async () =>
  (await bed.select<{ value: object }>(`SELECT value FROM agent_gateway.agent_setting WHERE key = 'autonomy'`))[0]!
    .value;

describe('who may write', () => {
  it('only the agent with its token', async () => {
    const answer = await bed.call('tasks', { body: TASK, headers: { Authorization: 'Bearer wrong' } });
    expect(answer.status).toBe(401);
    expect(answer.body).toEqual({ error: 'Invalid or missing service token', code: 'unauthorized' });
    const anonymous = await request(bed.app.getHttpServer()).post('/api/agent/v1/tasks').send(TASK);
    expect(anonymous.status).toBe(401);
  });

  it('only what a person approved: without a grant, or with one for something else, nothing happens', async () => {
    expect(await bed.call('tasks', { body: TASK })).toMatchObject({ status: 403, body: { code: 'approval_required' } });
    const answer = await bed.call('tasks', { body: TASK, headers: { 'X-Agent-Approval': 'nonsense' } });
    expect(answer).toMatchObject({ status: 403, body: { code: 'approval_required', reason: 'invalid_grant' } });
    expect(await taskCount()).toBe(0);
    expect(await countOf('agent_gateway.agent_action')).toBe(0);
  });

  it('alone only where the owner lets it, inside the low-risk caps', async () => {
    await bed.saveSetting('autonomy', { ops_tasks: 'auto_low' });
    expect((await bed.call('tasks', { body: TASK, key: 'a' })).status).toBe(200);
    expect(await bed.action('a')).toMatchObject({ approvalMode: 'auto_low', approverUserId: null });
  });

  it('nothing after the owner switched it off, except what protects and data', async () => {
    await bed.approved('tasks', TASK, 'before');
    await bed.saveSetting('growth.enabled', false);
    expect(await bed.approved('tasks', TASK)).toMatchObject({ status: 403, body: { code: 'agent_disabled' } });
    expect((await bed.call('actions/before/revert')).status).toBe(200);
    expect((await bed.call('notifications/admins', { body: { subject: 'S', message: 'M' } })).status).toBe(200);
  });
});

describe('a request', () => {
  it('is applied once per key, also when it is sent 15 times at once', async () => {
    const answers = await Promise.all(Array.from({ length: 15 }, () => bed.approved('tasks', TASK, 'same')));
    expect(answers.map(({ status }) => status)).toEqual(Array.from({ length: 15 }, () => 200));
    expect(new Set(answers.map(({ body }) => body.ref)).size).toBe(1);
    expect(await taskCount()).toBe(1);
    // A retry needs no approval any more.
    expect((await bed.call('tasks', { body: TASK, key: 'same' })).body).toEqual(answers[0]!.body);
    const other = await bed.approved('tasks', { ...TASK, title: 'Other' }, 'same');
    expect(other).toMatchObject({ status: 409, body: { code: 'conflict' } });
  });

  it('is only checked in a dry run', async () => {
    const answer = await bed.approved('tasks', TASK, 'dry');
    expect(answer.status).toBe(200);
    await bed.saveSetting('autonomy', { ops_tasks: 'auto_low' });
    const dry = await bed.call('tasks', { body: { ...TASK, dry_run: true }, key: 'other' });
    expect(dry.body).toEqual({ ref: 'dry-run', detail: expect.stringMatching(/^dry run: task #\d+ for warehouse/) });
    expect(await taskCount()).toBe(1);
    expect(await bed.action('other')).toBeUndefined();
  });

  it('is refused with the flat errors of the contract', async () => {
    const answer = await bed.approved('tasks', { ...TASK, title: '', extra: 1 });
    expect(answer).toMatchObject({ status: 400, body: { code: 'invalid_request' } });
    expect(answer.body.details).toEqual([expect.stringMatching(/^title: /), expect.stringMatching(/extra/)]);
    expect(await bed.call('tasks', { body: TASK, key: ' ' })).toMatchObject({
      status: 400,
      body: { error: 'Idempotency-Key header is required' },
    });
    expect(await bed.call('tasks', { body: TASK, headers: { 'X-Agent-Context': '[]' } })).toMatchObject({
      status: 400,
      body: { error: 'X-Agent-Context must be a JSON object' },
    });
    expect(await bed.call('orders')).toMatchObject({ status: 404, body: { code: 'not_found' } });
  });
});

describe('a revert', () => {
  it('happens once, for every key, and never of a revert', async () => {
    await bed.approved('tasks', TASK, 'a');
    const answers = await Promise.all(Array.from({ length: 10 }, () => bed.call('actions/a/revert')));
    const details = answers.map(({ body }) => body.detail);
    expect(details.filter((detail) => detail.startsWith('reverted tasks: '))).toHaveLength(1);
    expect(details.filter((detail) => detail.startsWith('already reverted (by '))).toHaveLength(9);
    expect(await bed.action('a')).toMatchObject({ status: 'reverted' });
    await bed.approved('tasks', TASK, 'b');
    await bed.call('actions/b/revert', { key: 'b:revert' });
    expect((await bed.call('actions/b:revert/revert')).status).toBe(400);
    expect((await bed.call('actions/unknown/revert')).status).toBe(404);
  });

  it('by an admin is kept with their name, once, and only where there is a way back', async () => {
    const revert = async (key: string, actor = bed.admin) => {
      const { status, body } = await bed.http().post(`/api/v1/admin/agent/actions/${key}/revert`).set(actor);
      return { status, body: body as { detail?: string; reason?: string } };
    };
    await bed.approved('tasks', TASK, 'a');
    expect((await revert('a', signedInAs({ userId: 1, role: 'STAFF' }))).status).toBe(403);
    const answers = await Promise.all(Array.from({ length: 5 }, () => revert('a')));
    expect(answers.filter(({ body }) => body.detail?.startsWith('reverted tasks: '))).toHaveLength(1);
    const [reverted] = await bed.select<{ key: string }>(
      `SELECT reverted_by_key AS key FROM agent_gateway.agent_action WHERE idempotency_key = 'a'`,
    );
    expect(await bed.action(reverted!.key)).toMatchObject({ approvalMode: 'admin', approverUserId: 9 });
    expect(await revert(reverted!.key)).toMatchObject({ status: 400 });
    expect((await revert('unknown')).status).toBe(404);
    await bed.call('marketing/metrics/sync', { key: 'm' });
    expect(await revert('m')).toMatchObject({ status: 409, body: { reason: 'NOTHING_TO_UNDO' } });
  });
});

describe('marketing of the agent', () => {
  const campaign = {
    ref: 'ag-1234abcd-o1',
    name: 'Autumn',
    objective: 'sales',
    channels: ['ads_meta'],
    duration_days: 10,
    budget_vnd: 2_000_000,
  };
  const AD = 'ag-1234abcd-o1-meta';
  const ad = {
    ref: AD,
    campaign_ref: campaign.ref,
    platform: 'meta',
    daily_budget_vnd: 200_000,
    duration_days: 5,
    link_path: '/shop',
    headline: 'New kits',
    primary_text: 'They fit well.',
    sku: 'KIT-1',
  };
  beforeEach(async () => {
    await addProduct(bed.sequelize, { sku: 'KIT-1' });
    await bed.approved('marketing/campaigns', campaign);
  });

  it('is written once with its record, pauses without an approval and gives its money back on a revert', async () => {
    const created = await bed.approved('marketing/ads', ad, 'ad');
    expect(created.status).toBe(200);
    expect(await bed.budget()).toMatchObject({ reservedVnd: 1_000_000 });
    expect((await bed.approved('marketing/ads', ad, 'ad')).body).toEqual(created.body);
    expect(await bed.action('ad')).toMatchObject({ status: 'applied', approvalMode: 'grant', threadId: 't1' });

    expect(await bed.call(`marketing/ads/${AD}/activate`)).toMatchObject({ status: 403 });
    expect((await bed.approved(`marketing/ads/${AD}/activate`, {})).status).toBe(200);
    // Protective, whatever is wrong with the approval it came with.
    const pause = await bed.call(`marketing/ads/${AD}/pause`, { key: 'p', headers: { 'X-Agent-Approval': 'x' } });
    expect(pause.status).toBe(200);
    expect(await bed.action('p')).toMatchObject({ writeClass: 'protective' });

    expect((await bed.call('actions/ad/revert')).status).toBe(200);
    expect(await bed.budget()).toMatchObject({ reservedVnd: 0 });
  });

  it('that a platform refused leaves the key free, and the next try with it goes through', async () => {
    bed.platforms.meta.before = () => Promise.reject(new PlatformError('Meta', 'Not allowed', { isRefused: true }));
    const refused = await bed.approved('marketing/ads', ad, 'ad');
    expect(refused).toMatchObject({ status: 502, body: { code: 'platform_error' } });
    expect(await bed.action('ad')).toMatchObject({ status: 'failed' });
    expect(await bed.budget()).toMatchObject({ reservedVnd: 0 });
    bed.platforms.meta.reset();
    expect((await bed.approved('marketing/ads', ad, 'ad')).status).toBe(200);
    expect(await bed.budget()).toMatchObject({ reservedVnd: 1_000_000 });
  });

  it('is only checked in a dry run', async () => {
    const dry = await bed.call('marketing/ads', { body: { ...ad, dry_run: true } });
    expect(dry).toMatchObject({ status: 403, body: { code: 'approval_required' } });
    expect(await countOf('marketing.ad_campaign')).toBe(0);
  });

  it('loses its freedom after an incident, or after two bad results in a row', async () => {
    await bed.saveSetting('autonomy', { ads_meta: 'auto_low', promotion: 'auto_low' });
    await bed.approved('marketing/ads', ad);
    await bed.call(`marketing/ads/${AD}/pause`, {
      headers: { 'X-Agent-Context': JSON.stringify({ action_id: 'guard-1' }) },
    });
    expect(await modes()).toMatchObject({ ads_meta: 'ask', promotion: 'auto_low' });

    const outcome = (thread: string) => ({
      thread_id: thread,
      capability: 'promotion',
      verdict: 'negative',
      measured_at: '2026-10-01T07:00:00+07:00',
    });
    const first = await bed.call('marketing/outcomes', { body: outcome('t1') });
    expect(first.body.detail).toBe('outcome negative for t1 (promotion)');
    const second = await bed.call('marketing/outcomes', { body: outcome('t2') });
    expect(second.body.detail).toBe('outcome negative for t2 (promotion); demoted to ask: promotion');
    expect(await modes()).toMatchObject({ promotion: 'ask' });
    expect(await bed.select('SELECT reason FROM agent_gateway.agent_setting_audit ORDER BY id')).toEqual([
      { reason: `auto-demotion: incident guard-1 (marketing/ads/${AD}/pause)` },
      { reason: 'auto-demotion: 2 kết quả âm liên tiếp' },
    ]);
  });
});

describe('data of the agent', () => {
  it('is recorded without an approval, once per key', async () => {
    const synced = await bed.call('marketing/metrics/sync', { key: 'm' });
    expect(synced.status).toBe(200);
    expect(await bed.action('m')).toMatchObject({ writeClass: 'ingestion', approvalMode: 'ingestion' });
    const market = await bed.call('market/observations', {
      body: {
        source: 'trends',
        observed_at: '2026-10-01T07:00:00+07:00',
        trends: [{ keyword: 'gunpla', date: '2026-09-30', interest: 40 }],
      },
    });
    expect(market.status).toBe(200);
  });

  it('a full market report of 500 prices is not too large', async () => {
    const added = await bed
      .http()
      .post('/api/v1/admin/market/competitors')
      .set({ ...bed.admin, 'Idempotency-Key': randomUUID() })
      .send({ name: 'Shop A', website: null });
    expect(added.status).toBe(201);
    const report = {
      source: 'competitor_sites',
      observed_at: '2026-10-01T07:00:00+07:00',
      competitor_prices: Array.from({ length: 500 }, (_, index) => ({
        competitor: 'Shop A',
        url: `https://shop-a.example/gunpla/${index}`,
        title: 'Mô hình '.repeat(25),
        price_vnd: 500_000,
      })),
    };
    expect((await bed.call('market/observations', { body: report })).body).toHaveProperty('ref');
  });

  it('every notice is kept; each is sent once a day, and 20 of them', async () => {
    const send = async (key: string) =>
      (await bed.call('notifications/admins', { body: { subject: 'S', message: 'M', dedupe_key: key } })).body.detail;
    expect(await send('n0')).toBe('kept for the admins: S');
    expect(await send('n0')).toBe('already sent today');
    for (let index = 1; index < 20; index += 1) await send(`n${index}`);
    expect(await send('n20')).toBe('not sent: 20 notifications today already');
    expect(await countOf('notifications.admin_notification')).toBe(22);
    expect(await countOf('notifications.admin_notification WHERE recipients > 0')).toBe(20);
  });
});

describe('the list for the admins', () => {
  it('shows what the agent did, the latest first, and only to an admin', async () => {
    await bed.approved('tasks', TASK, 'one');
    await bed.call('actions/one/revert', { key: 'two' });
    const get = async (query: string) => {
      const response = await bed.http().get(`/api/v1/admin/agent/actions${query}`).set(bed.admin);
      return response.body as { readonly total: number; readonly items: object[] };
    };
    const all = await get('');
    expect(all).toMatchObject({
      total: 2,
      items: [
        { idempotencyKey: 'two', writeClass: 'protective' },
        { idempotencyKey: 'one', status: 'reverted', revertedByKey: 'two' },
      ],
    });
    expect(all.items[0]).not.toHaveProperty('requestHash');
    expect((await get('?writeClass=shop_change')).total).toBe(1);
    expect((await get('?text=T1')).items).toMatchObject([{ idempotencyKey: 'one' }]);
    const staff = signedInAs({ userId: 3, role: 'STAFF' });
    expect((await bed.http().get('/api/v1/admin/agent/actions').set(staff)).status).toBe(403);
  });
});
