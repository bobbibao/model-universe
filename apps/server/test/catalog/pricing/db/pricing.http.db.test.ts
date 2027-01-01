import { randomUUID } from 'node:crypto';
import { listPriceVnd } from '@mu/domain';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { PricingFacade } from '#modules/catalog/pricing/index.js';
import { ProductsFacade } from '#modules/catalog/products/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF' });
const admin = signedInAs({ userId: 9, role: 'ADMIN' });
const secondAdmin = signedInAs({ userId: 10, role: 'ADMIN' });

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Test', 'Admin', now(), now() FROM unnest(ARRAY[9, 10]) AS id`,
  );
  await sequelize.query(
    `INSERT INTO marketplace.partner_profile
       (id, user_id, request_key, request_digest, application, current_evidence_ids, created_at, updated_at)
     VALUES (7, 9, '-', '-', '{}', '[]', now(), now())`,
  );
});
afterAll(() => app.close());

const URL = '/api/v1/admin/pricing';
const http = () => request(app.getHttpServer());
const post = (path: string, person = admin, body: object = {}) =>
  http().post(`${URL}/${path}`).set(person).set('Idempotency-Key', randomUUID()).send(body);
interface ICosts {
  readonly id: number;
  readonly version: number;
  readonly status: string;
}
const propose = async (productId: number, costs: object = {}, person = admin): Promise<ICosts> => {
  const answer = await post(`products/${productId}/costs`, person, { buyInVnd: 800_000, reason: 'Repaint', ...costs });
  expect(answer.status).toBe(201);
  return answer.body as ICosts;
};
const unitCost = async (productId: number) => {
  const items = await app.get(ProductsFacade).findSaleItems([productId]);
  return (await app.get(PricingFacade).unitCosts([...items.values()])).get(productId);
};
const audited = (entityType: string, entityId: number) =>
  sequelize.query(
    `SELECT action, actor_user_id AS "by" FROM audit.audit_event
     WHERE entity_type = :entityType AND entity_id = :entityId ORDER BY id`,
    { replacements: { entityType, entityId: String(entityId) }, type: QueryTypes.SELECT },
  );

describe('the costs of a product', () => {
  it('count once another admin approved them, until a newer version is approved', async () => {
    const productId = await addProduct(sequelize, { import_price_vnd: 500_000 });
    const first = await propose(productId, { repairVnd: 100_000 });
    expect(first).toMatchObject({ version: 1, status: 'DRAFT', packagingVnd: 0, proposedByUserId: 9 });
    expect(await unitCost(productId)).toBe(500_000);

    expect((await post(`costs/${first.id}/approval`)).body).toMatchObject({ reason: 'SEPARATE_APPROVER' });
    const approved = await post(`costs/${first.id}/approval`, secondAdmin);
    expect(approved.body).toMatchObject({ status: 'APPROVED', approvedByUserId: 10 });
    expect(await unitCost(productId)).toBe(900_000);
    expect((await post(`costs/${first.id}/approval`, secondAdmin)).body).toMatchObject({ reason: 'NOT_A_DRAFT' });
    expect((await post(`costs/${first.id}/withdrawal`)).body).toMatchObject({ reason: 'APPROVED_RECORD' });

    const second = await propose(productId, { buyInVnd: 700_000 }, secondAdmin);
    expect(second.version).toBe(2);
    await post(`costs/${second.id}/approval`).expect(200);
    expect(await unitCost(productId)).toBe(700_000);
    expect(await audited('cost_profile', first.id)).toEqual([
      { action: 'pricing.proposeCosts', by: 9 },
      { action: 'pricing.approveCosts', by: 10 },
    ]);
  });

  it('are taken back as a draft, once', async () => {
    const productId = await addProduct(sequelize);
    const { id } = await propose(productId);
    for (let time = 0; time < 2; time += 1)
      expect((await post(`costs/${id}/withdrawal`)).body).toMatchObject({ status: 'RETIRED' });
    expect((await post(`costs/${id}/approval`, secondAdmin)).status).toBe(409);
    expect(await audited('cost_profile', id)).toHaveLength(2);
    for (const action of ['approval', 'withdrawal']) expect((await post(`costs/999999/${action}`)).status).toBe(404);
  });

  it('have one approved version, whoever approves at the same time', async () => {
    const productId = await addProduct(sequelize);
    const drafts = await Promise.all(Array.from({ length: 6 }, () => propose(productId)));
    expect(drafts.map(({ version }) => version).toSorted((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    const answers = await Promise.all(drafts.map(({ id }) => post(`costs/${id}/approval`, secondAdmin)));
    expect(answers.map(({ status }) => status)).toEqual(Array<number>(6).fill(200));
    const statuses = await sequelize.query<{ status: string }>(
      'SELECT status FROM pricing.product_cost_profile WHERE product_id = :productId',
      { replacements: { productId }, type: QueryTypes.SELECT },
    );
    expect(statuses.filter(({ status }) => status === 'APPROVED')).toHaveLength(1);
  });

  it('refuses wrong amounts, a partner product and an unknown one', async () => {
    const productId = await addProduct(sequelize);
    for (const wrong of [
      { buyInVnd: 0 },
      { buyInVnd: 1.5 },
      { buyInVnd: 2_000_000_001 },
      { buyInVnd: 1, repairVnd: -1 },
      { buyInVnd: 1, reason: ' ' },
    ])
      expect((await post(`products/${productId}/costs`, admin, { reason: 'x', ...wrong })).status).toBe(400);
    const costs = { buyInVnd: 1, reason: 'x' };
    const partnerProduct = await addProduct(sequelize, { partner_id: 7 });
    expect((await post(`products/${partnerProduct}/costs`, admin, costs)).status).toBe(409);
    expect((await post('products/999999/costs', admin, costs)).status).toBe(404);
  });
});

describe('the selling price', () => {
  const approve = (productId: number, person = admin) => post(`products/${productId}/selling-price/approval`, person);

  it('is approved once', async () => {
    const productId = await addProduct(sequelize, { pricing_reference_member_vnd: 900_000 });
    await approve(productId).expect(204);
    await approve(productId, secondAdmin).expect(204);
    expect(await audited('product', productId)).toEqual([{ action: 'pricing.approveSellingPrice', by: 9 }]);
  });

  it('must exist and be the one of the shop', async () => {
    expect((await approve(await addProduct(sequelize))).body).toMatchObject({ reason: 'NO_TARGET_PRICE' });
    const partnerProduct = await addProduct(sequelize, { partner_id: 7, pricing_reference_member_vnd: 1 });
    expect((await approve(partnerProduct)).body).toMatchObject({ reason: 'PARTNER_LISTING_REQUIRED' });
    expect((await approve(999_999)).status).toBe(404);
  });
});

describe('the pricing page', () => {
  beforeEach(() => sequelize.query('UPDATE products.product SET is_archived = true'));
  const list = async (query = '') => {
    const answer = await http().get(`${URL}/products?${query}`).set(admin).expect(200);
    return answer.body as { items: { id: number }[]; total: number; summary: object };
  };
  const listed = async (query: string) => (await list(query)).items.map(({ id }) => id);

  it('shows what waits for somebody', async () => {
    const sellingPrices = [1, 7, 9, 10, 899_999, 900_000, 900_004, 1_050_000];
    const following = [];
    for (const price of sellingPrices)
      following.push(
        await addProduct(sequelize, {
          pricing_reference_member_vnd: price,
          price_vnd: listPriceVnd(price),
          target_price_approved_at: new Date(),
        }),
      );
    const mismatched = await addProduct(sequelize, { pricing_reference_member_vnd: 900_000, price_vnd: 1_000_001 });
    const atSellingPrice = await addProduct(sequelize, {
      name: '50%_off',
      list_price_verified: false,
      target_price_approved_at: new Date(),
    });
    await addProduct(sequelize, { partner_id: 7 });
    const { id } = await propose(mismatched);

    const all = await list('perPage=100');
    expect(all.items.map((product) => product.id)).toEqual([...following, mismatched, atSellingPrice]);
    expect(all.summary).toEqual({
      products: 10,
      pending: 1,
      mismatched: 1,
      sellingPriceUnapproved: 1,
      soldAtSellingPrice: 1,
    });
    expect((await list('filter=pending')).items).toMatchObject([
      { id: mismatched, isMismatched: true, unitCostVnd: 500_000, costs: [{ id, status: 'DRAFT' }] },
    ]);
    expect(await listed('filter=mismatched')).toEqual([mismatched]);
    expect(await listed('filter=sellingPriceUnapproved')).toEqual([mismatched]);
    expect(await listed('filter=soldAtSellingPrice')).toEqual([atSellingPrice]);
    expect(await listed(`q=${encodeURIComponent('%_O')}`)).toEqual([atSellingPrice]);
    expect(await listed('perPage=4&page=3')).toEqual([mismatched, atSellingPrice]);
  });

  it('is for admins only, like every change', async () => {
    for (const [person, status] of [
      [staff, 403],
      [customer, 403],
      [{}, 401],
    ] as const) {
      expect((await http().get(`${URL}/products`).set(person)).status).toBe(status);
      for (const path of [
        'products/1/selling-price/approval',
        'products/1/costs',
        'costs/1/approval',
        'costs/1/withdrawal',
      ])
        expect((await post(path, person)).status).toBe(status);
    }
  });
});

describe('the discounts of a campaign', () => {
  const run = <T>(work: Parameters<IUnitOfWork['run']>[0]) =>
    app.get<IUnitOfWork>(UNIT_OF_WORK).run(work) as Promise<T>;
  const salePrice = async (productId: number, now = new Date()) => {
    const items = await app.get(ProductsFacade).findSaleItems([productId]);
    return (await app.get(PricingFacade).salePrices([...items.values()], { now })).get(productId)?.salePriceVnd;
  };
  const hour = (count: number) => new Date(Date.now() + count * 3_600_000);

  it('run for their time and end together', async () => {
    const pricing = app.get(PricingFacade);
    const [a, b] = [await addProduct(sequelize), await addProduct(sequelize)];
    const items = [
      { productId: a, percent: 10 },
      { productId: b, percent: 20 },
    ];
    const campaign = { campaignRef: 'spring', startsAt: hour(-1), endsAt: hour(1), items };
    await run((transaction) => pricing.startDiscounts(campaign, transaction));
    await run((transaction) =>
      pricing.startDiscounts({ ...campaign, campaignRef: 'other', items: [{ productId: a, percent: 5 }] }, transaction),
    );
    expect([await salePrice(a), await salePrice(b)]).toEqual([900_000, 800_000]);
    expect(await salePrice(b, hour(2))).toBe(1_000_000);
    expect(await run((transaction) => pricing.endDiscounts('spring', transaction))).toBe(2);
    expect(await run((transaction) => pricing.endDiscounts('spring', transaction))).toBe(0);
    expect([await salePrice(a), await salePrice(b)]).toEqual([950_000, 1_000_000]);
  });

  it.each([
    [0, 1],
    [91, 1],
    [Number.NaN, 1],
    [10, -2],
  ])('refuses %s%% until hour %s', async (percent, endsIn) => {
    const productId = await addProduct(sequelize);
    const campaign = { campaignRef: 'x', startsAt: hour(-1), endsAt: hour(endsIn), items: [{ productId, percent }] };
    await expect(
      run((transaction) => app.get(PricingFacade).startDiscounts(campaign, transaction)),
    ).rejects.toMatchObject({ code: 'invalid_request' });
  });
});
