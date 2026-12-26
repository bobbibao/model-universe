import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { expect } from 'vitest';
import { OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import type { IListingGuaranteesView } from '#modules/partners/marketplace/application/guarantees/queries/guarantee.view.js';
import type { IListingView } from '#modules/partners/marketplace/application/listings/queries/listing.view.js';
import type { IPartnerView } from '#modules/partners/marketplace/application/partners/queries/partner.view.js';
import type { PartnerEvidencePurpose } from '#modules/partners/marketplace/application/shared/ports/evidence.store.interface.js';
import { InMemoryObjectStorage } from '#test/fakes/in-memory-object.storage.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

type Actor = Record<string, string>;

export const ADMIN_ID = 9;
export const admin = signedInAs({ userId: ADMIN_ID, role: 'ADMIN' });
export const staff = signedInAs({ userId: 8, role: 'STAFF', scopes: ['finance', 'compliance'] });
export const customer = (userId: number) => signedInAs({ userId, role: 'USER' });

export const application = {
  legalName: 'Nguyễn Văn Mẫu',
  displayName: 'Tiệm Mẫu Gunpla',
  phone: '0901234567',
  pickupAddress: '12 Đường Mẫu',
  experience: 'Kiểm tra từng runner và ghi rõ phần thiếu.',
  bankName: 'Ngân hàng Mẫu',
  bankAccount: '0012345678',
  accountHolder: 'NGUYEN VAN MAU',
};

export const content = {
  name: 'RG Gundam mẫu',
  brandName: 'Hãng mẫu',
  modelCode: 'RG-MAU',
  scale: '1/144',
  description: 'Đủ runner, có ghi rõ tình trạng.',
  condition: 'preowned',
  assemblyState: 'assembled',
  boxCondition: 'Hộp hơi móp',
  includedAccessories: ['Súng'],
  defects: ['Thiếu ăng-ten'],
  priceVnd: 150_000,
  stock: 1,
  dispatchDays: 2,
  categoryId: 1,
  conditionConfirmed: true,
};

const VERIFIED = {
  action: 'verify',
  reason: 'Giấy tờ khớp',
  identityVerified: true,
  bankVerified: true,
  maxListings: 20,
  maxListingValueVnd: 500_000,
};
export const APPROVED = {
  action: 'approve',
  reason: 'Ảnh và mô tả đúng',
  actualPhotosVerified: true,
  descriptionVerified: true,
};

/** The api on a real database, with one admin, a category and the conditions sellers may choose. */
export const createMarketplaceTestbed = async () => {
  const storage = new InMemoryObjectStorage();
  const app = await startApi({ override: (builder) => builder.overrideProvider(OBJECT_STORAGE).useValue(storage) });
  const sequelize = app.get(Sequelize);
  const run = (sql: string, replacements: Record<string, unknown> = {}) => sequelize.query(sql, { replacements });
  const select = <T extends object>(sql: string, replacements: Record<string, unknown> = {}) =>
    sequelize.query<T>(sql, { replacements, type: QueryTypes.SELECT });

  const addUser = async (id: number, role = 'USER') => {
    await run(
      `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, phone, role, created_at, updated_at)
       VALUES (:id, :id || '@test.example', '-', 'Mẫu', 'Khách', '0900000000', :role, now(), now())`,
      { id, role },
    );
    return id;
  };
  await addUser(ADMIN_ID, 'ADMIN');
  await run(`INSERT INTO categories.category (id, name, slug, created_at, updated_at)
             VALUES (1, 'Gunpla', 'gunpla', now(), now())`);
  await run(`INSERT INTO products.product_condition_type (key, name_vi, name_en, sku_suffix, created_at, updated_at)
             VALUES ('new', 'Mới', 'New', 'N', now(), now()), ('preowned', '2hand', 'Pre-owned', 'P', now(), now())`);

  const post = (path: string, actor: Actor, body: object, key: string = randomUUID()) =>
    request(app.getHttpServer())
      .post(`/api/v1/${path}`)
      .set({ ...actor, 'Idempotency-Key': key })
      .send(body);
  const get = (path: string, actor: Actor) => request(app.getHttpServer()).get(`/api/v1/${path}`).set(actor);

  let nextUserId = 100;
  const newCustomer = () => addUser(nextUserId++);

  const addEvidence = async (
    ownerUserId: number,
    purpose: PartnerEvidencePurpose | 'pawn' = 'partner_verification',
  ) => {
    const [file] = await select<{ id: number }>(
      `INSERT INTO media.media_object
         (uploaded_by_user_id, purpose, upload_id, key, original_name, mime_type, size_bytes, sha256)
       VALUES (:ownerUserId, :purpose, gen_random_uuid(), :key, 'giay-to.png', 'image/png', 100, 'x') RETURNING id`,
      { ownerUserId, purpose, key: `${randomUUID()}.png` },
    );
    return file!.id;
  };

  const addPhotos = async (ownerUserId: number, { isSameView = false } = {}) => {
    const files = await select<{ id: number }>(
      `INSERT INTO marketplace.partner_media
         (owner_user_id, url, sha256, original_name, publication_consent_at, created_at, updated_at)
       SELECT :ownerUserId, '/uploads/products/' || gen_random_uuid() || '.png',
              CASE WHEN :isSameView THEN 'same' ELSE gen_random_uuid()::text END, 'anh.png', now(), now(), now()
         FROM generate_series(1, 3) RETURNING id`,
      { ownerUserId, isSameView },
    );
    return files.map(({ id }) => id);
  };

  const apply = async (userId: number, changed: object = {}, key?: string) =>
    post(
      'partners/application',
      customer(userId),
      { application, evidenceIds: [await addEvidence(userId)], termsAccepted: true, ...changed },
      key,
    );
  const decide = (partnerId: number, body: object, actor = admin) =>
    post(`admin/partners/${partnerId}/actions`, actor, { reason: 'Đã kiểm tra', ...body });

  /** A verified seller with these limits. */
  const addSeller = async (limits: object = {}) => {
    const userId = await newCustomer();
    const applied = await apply(userId);
    expect(applied.status).toBe(201);
    const { id } = (applied.body as { partner: IPartnerView }).partner;
    const verified = await decide(id, { ...VERIFIED, ...limits, expectedVersion: 1 });
    expect(verified.status).toBe(200);
    return { userId, partnerId: id, actor: customer(userId) };
  };

  const createListing = async (userId: number, changed: object = {}, key?: string) =>
    post('partners/listings', customer(userId), { ...content, photoIds: await addPhotos(userId), ...changed }, key);
  const addListing = async (userId: number, changed: object = {}): Promise<IListingView> => {
    const created = await createListing(userId, changed);
    expect(created.status).toBe(201);
    return created.body as IListingView;
  };
  const act = (listing: Pick<IListingView, 'id' | 'version'>, userId: number, body: object) =>
    post(`partners/listings/${listing.id}/actions`, customer(userId), { expectedVersion: listing.version, ...body });
  const moderate = (listing: Pick<IListingView, 'id' | 'version'>, body: object) =>
    post(`admin/partner-listings/${listing.id}/actions`, admin, { expectedVersion: listing.version, ...body });

  /** A listing an admin approved; version 3. */
  const addApprovedListing = async (userId: number, changed: object = {}): Promise<IListingView> => {
    const draft = await addListing(userId, changed);
    const submitted = await act(draft, userId, { action: 'submit' });
    const approved = await moderate(submitted.body as IListingView, APPROVED);
    expect(approved.status).toBe(200);
    return approved.body as IListingView;
  };

  const approvePolicy = async (guaranteeRounding: 'ceil' | 'floor' | 'nearest') => {
    await run(
      `INSERT INTO policies.commerce_policy (name, version, settings, approved_by_user_id, reason, created_at)
       SELECT 'marketplace', coalesce(max(version), 0) + 1, :settings, :adminId, 'test', now()
         FROM policies.commerce_policy WHERE name = 'marketplace'`,
      { settings: JSON.stringify({ guaranteeBasisPoints: 1000, guaranteeRounding }), adminId: ADMIN_ID },
    );
  };
  const guaranteesOf = async (listingId: number): Promise<IListingGuaranteesView> =>
    (await get(`admin/partner-listings/${listingId}/guarantee`, admin)).body as IListingGuaranteesView;

  const addSale = (listingId: number) =>
    run(
      `WITH bought AS (
         INSERT INTO orders."order" (subtotal_vnd, total_vnd, recipient_name, phone, address, city, created_at, updated_at)
         VALUES (1, 1, '-', '-', '-', '-', now(), now()) RETURNING id)
       INSERT INTO orders.order_item
         (order_id, product_id, product_name, image_url, quantity, unit_price_vnd, created_at, updated_at)
       SELECT id, :listingId, '-', '-', 1, 1, now(), now() FROM bought`,
      { listingId },
    );

  /** The events in the outbox since the last call: only what was committed, the oldest first. */
  const takeEvents = async (): Promise<object[]> => {
    const rows = await select<{ topic: string; payload: object }>(
      'SELECT topic, payload FROM outbox.messages ORDER BY seq',
    );
    await run('TRUNCATE outbox.messages');
    return rows.map(({ topic, payload }) => ({ type: topic, ...payload }));
  };

  return {
    app,
    storage,
    run,
    select,
    post,
    get,
    newCustomer,
    addEvidence,
    addPhotos,
    apply,
    decide,
    addSeller,
    createListing,
    addListing,
    act,
    moderate,
    addApprovedListing,
    approvePolicy,
    guaranteesOf,
    addSale,
    takeEvents,
  };
};
export type MarketplaceTestbed = Awaited<ReturnType<typeof createMarketplaceTestbed>>;
