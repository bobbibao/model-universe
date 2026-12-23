import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { IListingView } from '#modules/partners/marketplace/application/queries/listing.view.js';
import {
  admin,
  APPROVED,
  content,
  createMarketplaceTestbed,
  customer,
  type MarketplaceTestbed,
  staff,
} from '../marketplace-testbed.js';

let bed: MarketplaceTestbed;
let uploadFolder: string;
let seller: Awaited<ReturnType<MarketplaceTestbed['addSeller']>>;
beforeAll(async () => {
  uploadFolder = await mkdtemp(join(tmpdir(), 'mu-uploads-'));
  process.env.UPLOAD_DIR = uploadFolder;
  bed = await createMarketplaceTestbed();
  seller = await bed.addSeller();
});
afterAll(async () => {
  await bed.app.close();
  await rm(uploadFolder, { recursive: true });
});
beforeEach(() => bed.takeEvents());

const stockOf = async (id: number) =>
  (await bed.select<{ stock: number }>('SELECT stock FROM products.product WHERE id = :id', { id }))[0]!.stock;

describe('a new listing', () => {
  it('is one draft for one key, whatever else the request claims', async () => {
    const photoIds = await bed.addPhotos(seller.userId);
    const key = randomUUID();
    const extra = { photoIds, partnerId: 999, isArchived: false, status: 'published' };
    await Promise.all([bed.createListing(seller.userId, extra, key), bed.createListing(seller.userId, extra, key)]);
    await bed.run('TRUNCATE platform.idempotency_key');
    const again = await bed.createListing(seller.userId, { photoIds }, key);
    expect(again.status).toBe(201);
    const listing = again.body as IListingView;
    expect(listing).toMatchObject({
      partnerId: seller.partnerId,
      status: 'draft',
      version: 1,
      priceVnd: 150_000,
      sku: expect.stringMatching(/^MU-P\d+-[0-9A-F]{16}$/),
    });
    expect(listing.photos.map(({ id }) => id)).toEqual(photoIds);
    expect(listing.events.map(({ action }) => action)).toEqual(['created']);
    expect(listing).not.toHaveProperty('requestDigest');
    const [product] = await bed.select(
      'SELECT is_archived, import_price_vnd, uuid, slug FROM products.product WHERE id = :id',
      {
        id: listing.id,
      },
    );
    expect(product).toMatchObject({
      is_archived: true,
      import_price_vnd: 0,
      slug: expect.stringMatching(/^rg-gundam-mau/),
    });

    await bed.run('TRUNCATE platform.idempotency_key');
    const other = await bed.createListing(seller.userId, { photoIds, priceVnd: 150_001 }, key);
    expect(other.status).toBe(409);
    expect(other.body).toMatchObject({ reason: 'PARTNER_STATE_CHANGED' });
  });

  it('gives two goods with one name their own address', async () => {
    const name = `Cùng tên ${randomUUID()}`;
    const [first, second] = [
      await bed.addListing(seller.userId, { name }),
      await bed.addListing(seller.userId, { name }),
    ];
    const slugs = await bed.select<{ slug: string }>(
      'SELECT slug FROM products.product WHERE id IN (:ids) ORDER BY id',
      {
        ids: [first.id, second.id],
      },
    );
    expect(slugs[1]!.slug.startsWith(`${slugs[0]!.slug}-`)).toBe(true);
  });

  it.each<object>([
    { conditionConfirmed: false },
    { priceVnd: 150_000.5 },
    { priceVnd: 0 },
    { stock: 100_001 },
    { dispatchDays: 31 },
    { condition: 'broken' },
    { modelCode: '' },
    { photoIds: [] },
    { categoryId: 999 },
  ])('is refused with %o', async (wrong) => {
    expect((await bed.createListing(seller.userId, wrong)).status).toBe(400);
  });

  it('of a used model is one unit with three different pictures of the seller', async () => {
    const same = await bed.createListing(seller.userId, {
      photoIds: await bed.addPhotos(seller.userId, { isSameView: true }),
    });
    expect(same.status).toBe(400);
    expect(same.body).toMatchObject({ reason: 'PARTNER_PHOTOS_INVALID' });
    expect((await bed.createListing(seller.userId, { stock: 2 })).status).toBe(400);
    const stolen = await bed.addPhotos((await bed.addSeller()).userId);
    expect((await bed.createListing(seller.userId, { photoIds: stolen })).status).toBe(404);
  });

  it('is not possible in a condition the shop does not sell', async () => {
    await bed.run(`UPDATE products.product_condition_type SET is_active = false WHERE key = 'new'`);
    const refused = await bed.createListing(seller.userId, { condition: 'new' });
    await bed.run(`UPDATE products.product_condition_type SET is_active = true`);
    expect(refused.status).toBe(400);
  });

  it('stays within the limits of the seller, also when two arrive together', async () => {
    const { userId, partnerId } = await bed.addSeller({ maxListings: 1, maxListingValueVnd: 300_000 });
    const answers = await Promise.all([bed.createListing(userId), bed.createListing(userId)]);
    expect(answers.map(({ status }) => status).toSorted()).toEqual([201, 409]);
    const tooMuch = await bed.createListing(userId, { condition: 'new', stock: 3 });
    expect(tooMuch.status).toBe(400);
    expect(tooMuch.body).toMatchObject({ reason: 'PARTNER_LIMIT_EXCEEDED' });

    const listing = answers.find(({ status }) => status === 201)!.body as IListingView;
    const submitted = await bed.act(listing, userId, { action: 'submit' });
    await bed.decide(partnerId, {
      action: 'restrict',
      expectedVersion: 2,
      maxListings: 1,
      maxListingValueVnd: 100_000,
    });
    const refused = await bed.moderate(submitted.body as IListingView, APPROVED);
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ reason: 'PARTNER_LIMIT_EXCEEDED' });
  });
});

describe('a review', () => {
  it('goes from draft to approved, and tells both sides', async () => {
    const draft = await bed.addListing(seller.userId);
    const submitted = await bed.act(draft, seller.userId, { action: 'submit' });
    expect(submitted.body).toMatchObject({ status: 'review', version: 2 });
    const listing = submitted.body as IListingView;
    expect((await bed.moderate(listing, { action: 'approve', reason: 'x' })).status).toBe(400);
    const edit = { ...content, photoIds: draft.photos.map(({ id }) => id), action: 'edit' };
    expect((await bed.act(listing, seller.userId, edit)).status).toBe(409);

    const approved = await bed.moderate(listing, APPROVED);
    expect(approved.body).toMatchObject({ status: 'approved', version: 3, seller: { partnerId: seller.partnerId } });
    const facts = { listingId: draft.id, partnerId: seller.partnerId, name: content.name };
    expect(await bed.takeEvents()).toEqual([
      { type: 'marketplace.ListingSubmitted.v1', ...facts, version: 2, priceVnd: 150_000 },
      {
        type: 'marketplace.ListingModerated.v1',
        ...facts,
        version: 3,
        sellerUserId: seller.userId,
        decision: 'approve',
        reason: APPROVED.reason,
      },
    ]);
    const [product] = await bed.select('SELECT is_archived FROM products.product WHERE id = :id', { id: draft.id });
    expect(product).toEqual({ is_archived: true });
    expect((await bed.act({ ...listing, version: 3 }, seller.userId, { action: 'publish' })).status).toBe(400);
  });

  it('takes one of two edits of the same version, and starts again as a draft', async () => {
    const draft = await bed.addListing(seller.userId);
    const { body } = await bed.act(draft, seller.userId, { action: 'submit' });
    const rejected = await bed.moderate(body as IListingView, { action: 'reject', reason: 'Thiếu mô tả' });
    const listing = rejected.body as IListingView;
    const photoIds = await bed.addPhotos(seller.userId);
    const edit = (description: string) =>
      bed.act(listing, seller.userId, { ...content, action: 'edit', photoIds, description });
    const answers = await Promise.all([edit('Mô tả A'), edit('Mô tả B')]);
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 409]);
    const edited = answers.find(({ status }) => status === 200)!.body as IListingView;
    expect(edited).toMatchObject({ status: 'draft', version: 4 });
    expect(edited.photos.map(({ id }) => id)).toEqual(photoIds);
  });

  it('never overwrites a stock the seller has not seen', async () => {
    const listing = await bed.addListing(seller.userId, { condition: 'new', stock: 3 });
    await bed.run('UPDATE products.product SET stock = 2 WHERE id = :id', { id: listing.id });
    const edit = { ...content, condition: 'new', photoIds: listing.photos.map(({ id }) => id), action: 'edit' };
    const refused = await bed.act(listing, seller.userId, { ...edit, stock: 3, expectedStock: 3 });
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ reason: 'STOCK_CHANGED' });
    expect(await stockOf(listing.id)).toBe(2);
    await bed.act(listing, seller.userId, { ...edit, stock: 3, expectedStock: 2 }).expect(200);
    expect(await stockOf(listing.id)).toBe(3);
  });

  it('keeps no reason when the seller hides it, and needs one from an admin', async () => {
    const listing = await bed.addListing(seller.userId);
    expect((await bed.moderate(listing, { action: 'hide' })).status).toBe(400);
    const hidden = await bed.act(listing, seller.userId, { action: 'hide', reason: 'của người bán' });
    expect((hidden.body as IListingView).events.at(-1)).toMatchObject({ action: 'hide', details: {} });
    expect(await bed.takeEvents()).toEqual([]);
  });

  it('writes a history the database protects', async () => {
    const { id } = await bed.addListing(seller.userId);
    await expect(
      bed.run(`UPDATE marketplace.partner_listing_event SET action = 'x' WHERE product_id = :id`, { id }),
    ).rejects.toThrow(/append-only/);
  });
});

describe('lists', () => {
  it('show a seller their own goods, the last changed first, and the id when both changed together', async () => {
    const { userId } = await bed.addSeller();
    const older = await bed.addListing(userId);
    const newer = await bed.addListing(userId);
    await bed.run('UPDATE products.product SET updated_at = now()');
    const own = await bed.get('partners/listings', customer(userId));
    const { rows, count } = own.body as { rows: { id: number }[]; count: number };
    expect(rows.map(({ id }) => id)).toEqual([newer.id, older.id]);
    expect(count).toBe(2);
    expect((await bed.get('partners/listings', customer(await bed.newCustomer()))).body).toEqual({
      rows: [],
      count: 0,
    });
  });

  it('show an admin first what waits for a review, with the name of the shop', async () => {
    const waiting = await bed.addListing(seller.userId);
    await bed.act(waiting, seller.userId, { action: 'submit' });
    await bed.addListing(seller.userId);
    const all = await bed.get('admin/partner-listings', admin);
    const { rows } = all.body as { rows: { id: number; status: string; partnerName: string }[] };
    expect(rows[0]).toMatchObject({ status: 'review', partnerName: 'Tiệm Mẫu Gunpla' });
    const isWaiting = rows.map(({ status }) => status === 'review');
    expect(isWaiting).toEqual(isWaiting.toSorted((a, b) => Number(b) - Number(a)));
  });
});

describe('pictures', () => {
  const png = Buffer.from('89504e470d0a1a0a0000', 'hex');
  const upload = (actor: Record<string, string>, file: Buffer, consent = 'true') =>
    request(bed.app.getHttpServer())
      .post('/api/v1/partners/listings/photos')
      .set(actor)
      .field('publicationConsent', consent)
      .attach('files', file, { filename: '../ảnh.png', contentType: 'image/png' });
  const filesOnDisk = () => readdir(join(uploadFolder, 'products')).catch(() => []);

  it('are kept with the consent of a verified seller', async () => {
    const saved = await upload(seller.actor, png);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject([
      { ownerUserId: seller.userId, url: expect.stringMatching(/^\/uploads\/products\/[0-9a-f-]{36}\.png$/) },
    ]);
    expect(await filesOnDisk()).toHaveLength(1);
  });

  it('are refused without consent, by their real content, and from anybody else', async () => {
    const before = await filesOnDisk();
    expect((await upload(seller.actor, png, 'false')).status).toBe(400);
    const fake = await upload(seller.actor, Buffer.from('not a picture'));
    expect(fake.status).toBe(400);
    expect(fake.body).toMatchObject({ reason: 'PARTNER_PHOTOS_INVALID' });
    expect((await upload(customer(await bed.newCustomer()), png)).status).toBe(409);
    expect((await upload({}, png)).status).toBe(401);
    expect(await filesOnDisk()).toEqual(before);
  });
});

describe('access', () => {
  it('another seller finds nothing, whatever the state and version of the listing', async () => {
    const listing = await bed.addListing(seller.userId);
    const strangers = [(await bed.addSeller()).userId, await bed.newCustomer()];
    for (const strangerId of strangers) {
      expect((await bed.get(`partners/listings/${listing.id}`, customer(strangerId))).status).toBe(404);
      for (const action of ['submit', 'hide'])
        expect((await bed.act({ ...listing, version: 77 }, strangerId, { action })).status).toBe(404);
      const photoIds = await bed.addPhotos(strangerId);
      expect((await bed.act(listing, strangerId, { ...content, photoIds, action: 'edit' })).status).toBe(404);
    }
  });

  it("the shop's own products are no listings", async () => {
    const [product] = await bed.select<{ id: number }>(
      `INSERT INTO products.product (uuid, slug, name, sku, brand_name, price_vnd, image_url, created_at, updated_at)
       VALUES (gen_random_uuid(), 'own', 'Own', 'OWN', 'x', 1, 'x', now(), now()) RETURNING id`,
    );
    expect((await bed.get(`admin/partner-listings/${product!.id}`, admin)).status).toBe(404);
    expect((await bed.moderate({ id: product!.id, version: 1 }, { action: 'hide', reason: 'x' })).status).toBe(404);
  });

  it('needs a signed-in person, and an admin for the moderation', async () => {
    expect((await bed.get('partners/listings', {})).status).toBe(401);
    expect((await bed.get('partners/listings/1', {})).status).toBe(401);
    expect((await bed.post('partners/listings', {}, {})).status).toBe(401);
    expect((await bed.post('partners/listings/1/actions', {}, {})).status).toBe(401);
    for (const [actor, status] of [
      [{}, 401],
      [seller.actor, 403],
      [staff, 403],
    ] as const) {
      expect((await bed.get('admin/partner-listings', actor)).status).toBe(status);
      expect((await bed.get('admin/partner-listings/1', actor)).status).toBe(status);
      expect((await bed.post('admin/partner-listings/1/actions', actor, {})).status).toBe(status);
    }
  });
});
