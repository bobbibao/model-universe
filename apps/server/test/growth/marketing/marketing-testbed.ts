import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import { AD_PLATFORM_ACCOUNTS } from '#modules/growth/marketing/application/ads/ports/ad-platform.interface.js';
import { FACEBOOK_PAGE } from '#modules/growth/marketing/application/posts/ports/facebook-page.interface.js';
import { PHOTO_DOWNLOAD } from '#modules/growth/marketing/application/media/ports/photo-download.interface.js';
import { type IAgentWriteRecord, MarketingFacade } from '#modules/growth/marketing/index.js';
import { FakeFacebookPage, fakeAdPlatforms } from '#test/fakes/fake-marketing-accounts.js';
import { InMemoryObjectStorage } from '#test/fakes/in-memory-object.storage.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

export const ADMIN_ID = 9;

/** The api with accounts that only remember what they were asked: nothing is posted, nothing is spent. */
export const startMarketing = async () => {
  const platforms = fakeAdPlatforms();
  const page = new FakeFacebookPage();
  const storage = new InMemoryObjectStorage();
  /** Photos on other sites, by their address. */
  const remotePhotos = new Map<string, Uint8Array>();
  const app = await startApi({
    override: (builder) =>
      builder
        .overrideProvider(AD_PLATFORM_ACCOUNTS)
        .useValue(platforms)
        .overrideProvider(FACEBOOK_PAGE)
        .useValue(page)
        .overrideProvider(OBJECT_STORAGE)
        .useValue(storage)
        .overrideProvider(PHOTO_DOWNLOAD)
        .useValue({ download: (url: string) => Promise.resolve(remotePhotos.get(url) ?? null) }),
  });
  const sequelize = app.get(Sequelize);
  const admin = signedInAs({ userId: ADMIN_ID, role: 'ADMIN' });
  const http = () => request(app.getHttpServer());
  const send = (method: 'post' | 'put', path: string, body: object = {}, key: string = randomUUID()) =>
    http()[method](`/api/v1/admin/marketing/${path}`).set(admin).set('Idempotency-Key', key).send(body);

  const saveSetting = (key: string, value: unknown) =>
    sequelize.query(
      `INSERT INTO agent_gateway.agent_setting (key, value, created_at, updated_at)
       VALUES (:key, :value, now(), now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      { replacements: { key, value: JSON.stringify(value) } },
    );

  return {
    app,
    platforms,
    page,
    storage,
    remotePhotos,
    sequelize,
    http,
    admin,
    facade: app.get(MarketingFacade),
    get: (path: string) => http().get(`/api/v1/admin/marketing/${path}`).set(admin),
    post: (path: string, body?: object, key?: string) => send('post', path, body, key),
    put: (path: string, body: object) => send('put', path, body),
    select: <T extends object>(sql: string) => sequelize.query<T>(sql, { type: QueryTypes.SELECT }),
    saveSetting,
    /** The record the gateway keeps of a write of the agent. */
    addRecord: async (): Promise<IAgentWriteRecord> => {
      const id = await insertRow(sequelize, 'agent_gateway.agent_action', {
        idempotency_key: randomUUID(),
        endpoint: 'marketing',
        request_hash: '-',
        response_body: '{}',
        created_at: new Date(),
        updated_at: new Date(),
      });
      return { open: () => Promise.resolve(id), close: () => Promise.resolve() };
    },
    /** An empty marketing with 10,000,000 VND for ads this month, and accounts that work. */
    reset: async () => {
      page.reset();
      for (const platform of Object.values(platforms)) platform.reset();
      await sequelize.query(`
        TRUNCATE marketing.marketing_campaign, marketing.marketing_post, marketing.ad_campaign,
                 marketing.ad_metric_daily, marketing.post_metric_daily, marketing.marketing_outcome,
                 marketing.marketing_budget_entry, marketing.marketing_budget_period, marketing.admin_marketing_draft,
                 agent_gateway.agent_setting, outbox.messages`);
      await saveSetting('growth.caps', {
        monthly_ad_cap_vnd: 10_000_000,
        per_campaign_vnd: 3_000_000,
        per_day_vnd: 500_000,
      });
    },
    events: async () =>
      (
        await sequelize.query<{ payload: object }>(
          `SELECT payload FROM outbox.messages WHERE topic = 'marketing.AdsStopped.v1' ORDER BY seq`,
          { type: QueryTypes.SELECT },
        )
      ).map(({ payload }) => payload),
    budget: async () =>
      (
        await sequelize.query<object>(
          `SELECT cap_vnd AS "capVnd", reserved_vnd AS "reservedVnd", spent_vnd AS "spentVnd"
             FROM marketing.marketing_budget_period`,
          { type: QueryTypes.SELECT },
        )
      )[0],
  };
};
export type MarketingTestbed = Awaited<ReturnType<typeof startMarketing>>;
