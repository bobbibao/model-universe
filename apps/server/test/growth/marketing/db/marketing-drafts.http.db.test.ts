import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PlatformError } from '#modules/growth/marketing/domain/shared/platform.error.js';
import { png } from '#test/fakes/pictures.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { type MarketingTestbed, startMarketing } from '../marketing-testbed.js';

const DAY_MS = 86_400_000;
const refused = new PlatformError('Meta', 'Not allowed', { isRefused: true });
const silent = new PlatformError('Meta', 'no answer.', { isRefused: false, isRetryable: true });

interface IDraft {
  readonly id: number;
  readonly ref: string;
  readonly status: string;
  readonly adStatus: string | null;
}

let bed: MarketingTestbed;
let galleryId: number;
beforeAll(async () => {
  bed = await startMarketing();
  const productId = await addProduct(bed.sequelize, { sku: 'KIT-1', name: 'Kit one' });
  await addProduct(bed.sequelize, { sku: 'KIT-2', is_archived: true });
  galleryId = await insertRow(bed.sequelize, 'products.product_image', {
    product_id: productId,
    url: '/gallery.webp',
    created_at: new Date(),
    updated_at: new Date(),
  });
});
afterAll(() => bed.app.close());
beforeEach(() => bed.reset());

const META = {
  name: 'Autumn sale',
  channel: 'meta',
  headline: 'New kits',
  primaryText: 'They fit well.',
  skus: ['KIT-1'],
  mediaKeys: ['product:KIT-1'],
  dailyBudgetVnd: 200_000,
  durationDays: 5,
};
const POST = { name: 'Hello', channel: 'facebook', message: 'New kits are here', linkPath: '/shop' };

const save = async (content: object): Promise<IDraft> => {
  const saved = await bed.post('drafts', content);
  expect(saved.status).toBe(201);
  return saved.body as IDraft;
};
const send = async (content: object): Promise<IDraft> => {
  const { id } = await save(content);
  const published = await bed.post(`drafts/${id}/publish`);
  expect(published.status).toBe(200);
  return published.body as IDraft;
};
const change = async (draft: IDraft, action: string) => bed.post(`drafts/${draft.id}/${action}`);

describe('access', () => {
  it.each(['drafts', 'options', 'campaigns', 'scorecard'])('to %s is only for admins', async (path) => {
    const url = `/api/v1/admin/marketing/${path}`;
    expect((await bed.http().get(url)).status).toBe(401);
    expect(
      (
        await bed
          .http()
          .get(url)
          .set(signedInAs({ userId: 3, role: 'STAFF' }))
      ).status,
    ).toBe(403);
    expect((await bed.get(path)).status).toBe(200);
  });

  it('to what costs money needs an Idempotency-Key', async () => {
    const { id } = await save(META);
    expect((await bed.http().post(`/api/v1/admin/marketing/drafts/${id}/publish`).set(bed.admin)).status).toBe(400);
  });
});

describe('a draft', () => {
  it('is kept as it was written, and can be changed until it is sent', async () => {
    const draft = await save({ ...META, name: ' Autumn sale ', headlines: ['a', ' '] });
    expect(draft).toMatchObject({
      status: 'draft',
      adStatus: null,
      content: { name: 'Autumn sale', headlines: ['a'], scheduledAt: null, linkPath: '/' },
    });
    const later = new Date(Date.now() + DAY_MS).toISOString();
    const changed = await bed.put(`drafts/${draft.id}`, { ...META, startsAt: later });
    expect(changed.body).toMatchObject({ id: draft.id, content: { startsAt: later, headlines: [] } });
    const newer = await save(POST);
    const listed = (await bed.get('drafts')).body as { items: IDraft[]; total: number };
    expect(listed.items.map(({ id }) => id)).toEqual([newer.id, draft.id]);
    expect(listed.total).toBe(2);
    expect((await bed.put('drafts/999999', META)).status).toBe(404);
    expect((await bed.get('drafts/999999')).status).toBe(404);
  });

  it('of the shop today is read, which named one product and one file', async () => {
    await insertRow(bed.sequelize, 'marketing.admin_marketing_draft', {
      ref: 'adm-old',
      created_by_user_id: 9,
      input: JSON.stringify({ name: 'Old', channel: 'facebook', sku: 'KIT-1', dailyBudgetVnd: 1, durationDays: 7 }),
      created_at: new Date(),
      updated_at: new Date(),
    });
    expect((await bed.get('drafts')).body).toMatchObject({
      items: [{ content: { skus: ['KIT-1'], mediaKeys: ['product:KIT-1'], startsAt: null } }],
    });
  });
});

describe('a post', () => {
  it('goes up once, with its photos and a link that names the campaign', async () => {
    const draft = await send({ ...POST, skus: ['KIT-1'], mediaKeys: [`image:${galleryId}`, 'product:KIT-1'] });
    expect(draft).toMatchObject({ status: 'submitted', campaignStatus: 'active', postStatus: 'published' });
    expect(bed.page.posts).toEqual([
      {
        message: POST.message,
        link: `https://shop.example/shop?utm_source=facebook&utm_medium=social&utm_campaign=${draft.ref}`,
        imageUrls: ['https://shop.example/gallery.webp', 'https://shop.example/rx-78-2.webp'],
        scheduledAt: null,
      },
    ]);
    expect((await change(draft, 'publish')).body).toMatchObject({ status: 'submitted', externalId: 'post-1' });
    expect(bed.page.posts).toHaveLength(1);
    expect((await bed.put(`drafts/${draft.id}`, POST)).body).toMatchObject({ reason: 'DRAFT_SUBMITTED' });

    // One that is up stays up when its campaign ends.
    expect((await change(draft, 'end')).body).toMatchObject({ campaignStatus: 'ended', postStatus: 'published' });
  });

  it('that is only planned is deleted when its campaign ends', async () => {
    const scheduledAt = new Date(Date.now() + DAY_MS).toISOString();
    const draft = await send({ ...POST, scheduledAt });
    expect(draft).toMatchObject({ postStatus: 'scheduled' });
    expect((await change(draft, 'end')).body).toMatchObject({ campaignStatus: 'ended', postStatus: 'removed' });
    expect(bed.page.calls.at(-1)).toEqual(['remove', 'post-1']);
  });

  it('that Facebook refused can be sent again; one it did not confirm is not', async () => {
    const { id } = await save(POST);
    bed.page.before = () => Promise.reject(refused);
    expect((await bed.post(`drafts/${id}/publish`)).body).toMatchObject({ reason: 'PLATFORM_ERROR' });
    expect((await bed.get(`drafts/${id}`)).body).toMatchObject({ status: 'draft', campaignStatus: null });

    bed.page.before = () => Promise.reject(silent);
    const unknown = await bed.post(`drafts/${id}/publish`);
    expect([unknown.status, unknown.body]).toEqual([503, expect.objectContaining({ reason: 'POST_UNCONFIRMED' })]);
    bed.page.before = undefined;
    expect((await bed.post(`drafts/${id}/publish`)).body).toMatchObject({ postStatus: 'unconfirmed' });
    expect(bed.page.posts).toEqual([]);
  });

  it.each([
    [{ mediaKeys: ['product:KIT-1'] }, 'MEDIA_INVALID'],
    [{ mediaKeys: ['asset:999'] }, 'MEDIA_INVALID'],
    [{ skus: ['KIT-2'] }, 'PRODUCT_NOT_FOUND'],
    [{ message: '' }, 'DRAFT_INCOMPLETE'],
  ])('is not sent with %j', async (changes, reason) => {
    const { id } = await save({ ...POST, ...changes });
    expect((await bed.post(`drafts/${id}/publish`)).body).toMatchObject({ reason });
    expect((await bed.get(`drafts/${id}`)).body).toMatchObject({ status: 'draft' });
    expect(bed.page.calls).toEqual([]);
  });
});

describe('an ad', () => {
  it('is created paused with its budget reserved, starts, pauses and gives back the rest at its end', async () => {
    const draft = await send(META);
    expect(draft).toMatchObject({ campaignStatus: 'paused', adStatus: 'paused', externalId: `meta:${draft.ref}-ad` });
    expect(bed.platforms.meta.specs).toMatchObject([
      {
        dailyBudgetVnd: 200_000,
        landingUrl: `https://shop.example/?utm_source=facebook&utm_medium=cpc&utm_campaign=${draft.ref}&utm_content=${draft.ref}-ad`,
        creative: { headline: 'New kits', mediaUrl: 'https://shop.example/rx-78-2.webp' },
      },
    ]);
    expect(await bed.budget()).toEqual({ capVnd: 10_000_000, reservedVnd: 1_000_000, spentVnd: 0 });

    expect((await change(draft, 'activate')).body).toMatchObject({ campaignStatus: 'active', adStatus: 'active' });
    expect((await change(draft, 'activate')).status).toBe(200);
    expect((await change(draft, 'pause')).body).toMatchObject({ adStatus: 'paused' });
    expect((await change(draft, 'activate')).body).toMatchObject({ adStatus: 'active' });
    expect((await change(draft, 'end')).body).toMatchObject({ campaignStatus: 'ended', adStatus: 'ended' });
    expect(bed.platforms.meta.calls.map(([method]) => method)).toEqual([
      'create',
      'activate',
      'pause',
      'activate',
      'pause',
    ]);
    expect(await bed.budget()).toMatchObject({ reservedVnd: 0 });
    expect(await bed.events()).toMatchObject([
      { cause: 'ad_paused', subject: `${draft.ref}-ad`, byUserId: 9 },
      { cause: 'campaign_ended', subject: draft.ref, adCount: 1 },
    ]);
    expect((await change(draft, 'activate')).body).toMatchObject({ reason: 'CAMPAIGN_CLOSED' });
    expect((await change(draft, 'end')).status).toBe(200);
  });

  it('leaves nothing behind when its platform refuses it', async () => {
    const { id } = await save(META);
    bed.platforms.meta.before = () => Promise.reject(refused);
    const answer = await bed.post(`drafts/${id}/publish`);
    expect([answer.status, answer.body]).toEqual([503, expect.objectContaining({ error: 'Meta: Not allowed' })]);
    expect((await bed.get(`drafts/${id}`)).body).toMatchObject({
      status: 'draft',
      campaignStatus: null,
      adStatus: null,
    });
    expect(await bed.budget()).toMatchObject({ reservedVnd: 0 });
    bed.platforms.meta.before = undefined;
    expect((await bed.post(`drafts/${id}/publish`)).body).toMatchObject({ adStatus: 'paused' });
    expect(await bed.budget()).toMatchObject({ reservedVnd: 1_000_000 });
  });

  it('is not created on a platform the shop has not connected', async () => {
    const { id } = await save(META);
    bed.platforms.meta.mode = 'off';
    expect((await bed.post(`drafts/${id}/publish`)).body).toMatchObject({ reason: 'PLATFORM_NOT_CONNECTED' });
    expect(await bed.budget()).toBeUndefined();
  });

  it('stays paused when its platform does not start it', async () => {
    const draft = await send(META);
    bed.platforms.meta.before = (method) => (method === 'activate' ? Promise.reject(silent) : undefined);
    expect((await change(draft, 'activate')).status).toBe(503);
    expect((await bed.get(`drafts/${draft.id}`)).body).toMatchObject({ adStatus: 'paused', campaignStatus: 'paused' });
    // It may have started after all.
    await bed.facade.followUp();
    expect(bed.platforms.meta.calls.at(-1)).toEqual(['pause', `meta:${draft.ref}-ad`]);
  });

  it('that somebody stops while it starts does not deliver', async () => {
    const draft = await send(META);
    bed.platforms.meta.before = async (method) => {
      if (method !== 'activate') return;
      bed.platforms.meta.before = undefined;
      expect((await change(draft, 'pause')).body).toMatchObject({ adStatus: 'paused' });
    };
    await change(draft, 'activate');
    expect(bed.platforms.meta.calls.at(-1)?.[0]).toBe('pause');
  });

  it('counts as stopped at once, and its platform is asked until it confirms', async () => {
    const draft = await send(META);
    await change(draft, 'activate');
    bed.platforms.meta.before = () => Promise.reject(silent);
    const paused = await bed.post(`ads/${draft.ref}-ad/pause`);
    expect(paused.body).toEqual({ stoppedAds: 1, unconfirmedAds: 1 });
    await bed.facade.followUp();
    bed.platforms.meta.before = undefined;
    const before = bed.platforms.meta.calls.length;
    await bed.facade.followUp();
    await bed.facade.followUp();
    expect(bed.platforms.meta.calls.slice(before)).toEqual([['pause', `meta:${draft.ref}-ad`]]);
    expect((await bed.post(`ads/${draft.ref}-ad/pause`)).body).toEqual({ stoppedAds: 0, unconfirmedAds: 0 });
    expect((await bed.post('ads/unknown-ad/pause')).status).toBe(404);
  });

  it('is refused when the month has no money left, also when several come at once', async () => {
    const drafts = await Promise.all(
      Array.from({ length: 4 }, () => save({ ...META, dailyBudgetVnd: 1_000_000, durationDays: 4 })),
    );
    const answers = await Promise.all(drafts.map(({ id }) => bed.post(`drafts/${id}/publish`)));
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 200, 409, 409]);
    expect(answers.find(({ status }) => status === 409)?.body).toMatchObject({ reason: 'BUDGET_EXCEEDED' });
    expect(await bed.budget()).toMatchObject({ reservedVnd: 8_000_000 });
  });

  it('that a crash left half sent is given up after a while', async () => {
    const draft = await send(META);
    await bed.sequelize.query(
      `UPDATE marketing.ad_campaign SET status = 'creating', external_id = NULL, created_at = now() - interval '1 hour'`,
    );
    await bed.facade.followUp();
    expect((await bed.get(`drafts/${draft.id}`)).body).toMatchObject({ status: 'draft', adStatus: null });
    expect(await bed.budget()).toMatchObject({ reservedVnd: 0 });
  });
});

it('answers a repeated request with what it did the first time', async () => {
  const { id } = await save(META);
  const key = randomUUID();
  const [first, second] = [
    await bed.post(`drafts/${id}/publish`, {}, key),
    await bed.post(`drafts/${id}/publish`, {}, key),
  ];
  expect(second.body).toEqual(first.body);
  expect(bed.platforms.meta.calls).toHaveLength(1);
});

describe('files', () => {
  const upload = (content: Buffer, name: string) =>
    bed.http().post('/api/v1/admin/marketing/assets').set(bed.admin).attach('file', content, name);

  it('are pictures and videos, which posts and ads then use', async () => {
    const picture = await upload(png('banner'), 'banner.png');
    expect([picture.status, picture.body]).toEqual([
      201,
      expect.objectContaining({ kind: 'image', title: 'banner.png' }),
    ]);
    const video = await upload(Buffer.from('000000186674797069736f6d00000200', 'hex'), 'clip.mp4');
    expect(video.body).toMatchObject({ kind: 'video' });
    expect((await upload(Buffer.from('%PDF-1.7 a document'), 'x.png')).body).toMatchObject({ reason: 'FILE_TYPE' });

    const { assets, products, modes } = (await bed.get('options')).body as {
      assets: { id: number; url: string }[];
      products: unknown;
      modes: unknown;
    };
    expect(assets.map(({ id }) => id)).toEqual([video, picture].map(({ body }) => (body as { id: number }).id));
    expect(products).toMatchObject([
      { sku: 'KIT-1', listPriceVnd: 1_000_000, images: [{ id: galleryId, url: '/gallery.webp' }] },
    ]);
    expect(modes).toEqual({ facebook: 'fake', meta: 'fake', google: 'fake', tiktok: 'fake' });

    const [clip, banner] = assets.map(({ id }) => `asset:${id}`);
    const tiktok = { ...META, channel: 'tiktok', adText: 'Look', skus: [] };
    await send({ ...tiktok, mediaKeys: [clip] });
    expect(bed.platforms.tiktok.specs[0]!.creative.mediaUrl).toBe(assets[0]!.url);
    const { id } = await save({ ...tiktok, mediaKeys: [banner] });
    expect((await bed.post(`drafts/${id}/publish`)).body).toMatchObject({ reason: 'MEDIA_INVALID' });
  });
});
