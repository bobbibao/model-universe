import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CommandBus } from '@nestjs/cqrs';
import { ReceiveStockCommand } from '#modules/catalog/inventory/application/commands/receive-stock/receive-stock.command.js';
import { TransferStockCommand } from '#modules/catalog/inventory/application/commands/transfer-stock/transfer-stock.command.js';
import { insertRow } from '#test/support/insert-row.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF' });
const admin = signedInAs({ userId: 9, role: 'ADMIN' });

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     VALUES (9, '9@test.example', '-', 'Bảo', 'Lê', now(), now())`,
  );
  await sequelize.query(
    `INSERT INTO marketplace.partner_profile
       (id, user_id, request_key, request_digest, application, current_evidence_ids, created_at, updated_at)
     VALUES (7, 9, '-', '-', '{}', '[]', now(), now())`,
  );
});
afterAll(() => app.close());

const http = () => request(app.getHttpServer());
const get = (path: string, person = staff) => http().get(`/api/v1/admin/${path}`).set(person);
const post = (path: string, body: object, person = admin, key: string = randomUUID()) =>
  http().post(`/api/v1/admin/${path}`).set(person).set('Idempotency-Key', key).send(body);
const addSupplier = async (body: object = {}): Promise<number> => {
  const answer = await post('suppliers', { name: 'Bandai Spirits', ...body });
  expect(answer.status).toBe(201);
  return (answer.body as { id: number }).id;
};
/** Sorted into the catalog, so goods may come in. */
const addReceivable = (columns: object = {}) => addProduct(sequelize, { combination_key: randomUUID(), ...columns });
const select = <T extends object>(sql: string, id: number) =>
  sequelize.query<T>(sql, { replacements: { id }, type: QueryTypes.SELECT });
const product = async (id: number) =>
  (
    await select<{ stock: number; cost: number }>(
      'SELECT stock, import_price_vnd AS cost FROM products.product WHERE id = :id',
      id,
    )
  )[0]!;
const movements = (id: number) =>
  select(
    `SELECT quantity_change AS "change", stock_after AS "after", cause, cause_id AS "causeId"
     FROM inventory.stock_movement WHERE product_id = :id ORDER BY id`,
    id,
  );

describe('suppliers', () => {
  it('are saved with clean contacts', async () => {
    const answer = await post('suppliers', {
      name: ' Kotobukiya ',
      contactName: ' ',
      contactPhone: '+81 3-1234.5678',
      contactEmail: 'Sales@Koto.example',
      website: 'https://koto.example',
    });
    expect(answer.body).toMatchObject({
      name: 'Kotobukiya',
      contactName: null,
      contactPhone: '+81 3-1234.5678',
      contactEmail: 'sales@koto.example',
      logo: null,
      isActive: true,
    });
    for (const wrong of [
      { name: ' ' },
      { name: 'A', contactPhone: '12' },
      { name: 'A', contactEmail: 'no' },
      { name: 'A', website: 'javascript:alert(1)' },
    ])
      expect((await post('suppliers', wrong)).status).toBe(400);
  });

  it('are found by name or contact, in pages that never overlap', async () => {
    const ids = [];
    for (let index = 0; index < 3; index += 1) ids.push(await addSupplier({ name: 'Same 100%', contactName: 'Mai' }));
    await addSupplier({ name: 'Same 1000' });
    const page = async (query: string) =>
      (await get(`suppliers?${query}`).expect(200)).body as { items: { id: number }[]; total: number };
    const first = await page('q=100%25&sort=name&perPage=2');
    const second = await page('q=100%25&sort=name&perPage=2&page=2');
    expect(first.total).toBe(3);
    expect([...first.items, ...second.items].map(({ id }) => id)).toEqual(ids);
    expect((await page('q=mai&sort=createdAt&direction=desc')).items.map(({ id }) => id)).toEqual(ids.toReversed());
    expect((await get('suppliers?sort=logo')).status).toBe(400);
  });

  it('are offered for receipts only while the shop buys from them', async () => {
    const id = await addSupplier({ name: 'Closed' });
    const details = { name: 'Closed', isActive: false };
    await http().put(`/api/v1/admin/suppliers/${id}`).set(admin).send(details).expect(200);
    const { body } = (await get('suppliers/options').expect(200)) as { body: { id: number }[] };
    expect(body.map((option) => option.id)).not.toContain(id);
    expect((await get('suppliers?status=inactive')).body).toMatchObject({ items: [{ id }], total: 1 });
    expect((await http().put('/api/v1/admin/suppliers/999999').set(admin).send(details)).status).toBe(404);
  });

  it('are deleted only without products and receipts', async () => {
    const remove = (id: number) => http().delete(`/api/v1/admin/suppliers/${id}`).set(admin);
    const [unused, named, bought] = [await addSupplier(), await addSupplier(), await addSupplier()];
    await addProduct(sequelize, { supplier_id: named });
    const items = [{ productId: await addReceivable(), quantity: 1, importPriceVnd: 0 }];
    await post('stock-imports', { supplierId: bought, items }).expect(201);
    expect((await remove(unused)).status).toBe(204);
    expect((await remove(unused)).status).toBe(404);
    for (const id of [named, bought]) expect((await remove(id)).body).toMatchObject({ reason: 'SUPPLIER_IN_USE' });
  });
});

describe('taking in goods', () => {
  it('adds to the stock, keeps the latest cost, writes the ledger and tells the other modules', async () => {
    const supplierId = await addSupplier();
    const [a, b] = [await addReceivable({ stock: 0 }), await addReceivable({ stock: 5 })];
    const answer = await post('stock-imports', {
      supplierId,
      note: ' Tháng 12 ',
      items: [
        { productId: b, quantity: 2, importPriceVnd: 300_000 },
        { productId: a, quantity: 3, importPriceVnd: 400_000 },
      ],
    });
    expect(answer.status).toBe(201);
    const { id } = answer.body as { id: number };
    expect(answer.body).toMatchObject({
      supplier: { id: supplierId, name: 'Bandai Spirits' },
      createdByName: 'Lê Bảo',
      note: 'Tháng 12',
      totalCostVnd: 1_800_000,
      items: [
        { productId: a, quantity: 3, importPriceVnd: 400_000, name: 'RX-78-2' },
        { productId: b, quantity: 2, importPriceVnd: 300_000 },
      ],
    });
    expect(await product(a)).toEqual({ stock: 3, cost: 400_000 });
    expect(await product(b)).toEqual({ stock: 7, cost: 300_000 });
    expect(await movements(b)).toEqual([{ change: 2, after: 7, cause: 'stock_import', causeId: id }]);
    const events = await select(
      `SELECT payload FROM outbox.messages
       WHERE topic = 'inventory.StockReceived.v1' AND payload @> jsonb_build_object('stockImportId', :id)`,
      id,
    );
    expect(events).toEqual([{ payload: { stockImportId: id, productIds: [a, b] } }]);
    expect((await get(`stock-imports/${id}`)).body).toEqual(answer.body);
    expect((await get(`stock-imports?supplierId=${supplierId}`)).body).toEqual({
      items: [answer.body],
      page: 1,
      perPage: 10,
      total: 1,
    });
    await post('stock-imports', { supplierId, items: [{ productId: b, quantity: 1, importPriceVnd: 350_000 }] }).expect(
      201,
    );
    expect((await get(`stock-imports?productId=${a}&supplierId=${supplierId}`).expect(200)).body).toMatchObject({
      items: [answer.body],
      total: 1,
    });
    await get('stock-imports?productId=invalid').expect(400);
    expect((await get('stock-imports/999999')).status).toBe(404);
  });

  it('counts one receipt once, sent again or several times at once', async () => {
    const supplierId = await addSupplier();
    const productId = await addReceivable({ stock: 0 });
    const receipt = { supplierId, note: null, items: [{ productId, quantity: 4, importPriceVnd: 1 }] };
    const key = randomUUID();
    await post('stock-imports', receipt, admin, key).expect(201);
    await post('stock-imports', receipt, admin, key).expect(201);
    // Also without the store of the answers, such as after a crash.
    const bought = { ...receipt, source: null, items: receipt.items.map((item) => ({ ...item, location: null })) };
    const ids = await Promise.all(
      Array.from({ length: 15 }, () => app.get(CommandBus).execute(new ReceiveStockCommand(bought, 9, 'once'))),
    );
    expect(new Set(ids).size).toBe(1);
    expect((await product(productId)).stock).toBe(8);
  });

  it('loses nothing when many receipts of the same products arrive at once', async () => {
    const [a, b] = [await addReceivable({ stock: 0 }), await addReceivable({ stock: 0 })];
    const line = (productId: number) => ({ productId, quantity: 1, importPriceVnd: 1 });
    const suppliers = await Promise.all(Array.from({ length: 10 }, () => addSupplier()));
    const answers = await Promise.all(
      suppliers.map((supplierId, index) =>
        post('stock-imports', { supplierId, items: index % 2 ? [line(a), line(b)] : [line(b), line(a)] }),
      ),
    );
    expect(answers.map(({ status }) => status)).toEqual(Array<number>(10).fill(201));
    expect([(await product(a)).stock, (await product(b)).stock]).toEqual([10, 10]);
  });

  it.each([
    ['PARTNER_LISTING_REQUIRED', { partner_id: 7 }],
    ['CATALOG_REVIEW_REQUIRED', { combination_key: null }],
    ['CATALOG_REVIEW_REQUIRED', { catalog_review_required: true }],
    ['REAL_PHOTO_REQUIRED', { item_type_key: 'preowned' }],
  ])('refuses all of it with %s for %j', async (reason, columns) => {
    const good = await addReceivable({ stock: 1 });
    const items = [good, await addReceivable(columns)].map((productId) => ({
      productId,
      quantity: 1,
      importPriceVnd: 9,
    }));
    const answer = await post('stock-imports', { supplierId: await addSupplier(), items });
    expect(answer.status).toBe(409);
    expect(answer.body).toMatchObject({ reason });
    expect(await product(good)).toEqual({ stock: 1, cost: 500_000 });
  });

  it('takes in second-hand goods with a photo of the shop', async () => {
    const productId = await addReceivable({ item_type_key: 'preowned', image_url: '/uploads/1.webp' });
    const items = [{ productId, quantity: 1, importPriceVnd: 1 }];
    await post('stock-imports', { supplierId: await addSupplier(), items }).expect(201);
  });

  it('refuses a wrong receipt', async () => {
    const supplierId = await addSupplier();
    const closed = await addSupplier({ isActive: false });
    const line = { productId: await addReceivable(), quantity: 1, importPriceVnd: 1 };
    for (const wrong of [
      { supplierId: closed, items: [line] },
      { supplierId: 999_999, items: [line] },
      { supplierId, items: [] },
      { supplierId, items: [line, line] },
      { supplierId, items: [{ ...line, productId: 999_999 }] },
      { supplierId, items: [{ ...line, quantity: 0 }] },
      { supplierId, items: [{ ...line, quantity: 100_001 }] },
      { supplierId, items: [{ ...line, quantity: 1.5 }] },
      { supplierId, items: [{ ...line, importPriceVnd: -1 }] },
      { supplierId, items: [line], note: 'x'.repeat(501) },
    ])
      expect((await post('stock-imports', wrong)).status).toBe(400);
  });
});

describe('correcting the stock', () => {
  const adjust = (body: object, person = admin) =>
    post('stock-adjustments', { correction: { mode: 'set', value: 3 }, reason: 'count', ...body }, person);

  it('keeps who changed what and why, the newest first', async () => {
    const productId = await addProduct(sequelize, { stock: 5 });
    const answer = await adjust({ items: [{ productId, expectedStock: 5 }], reason: 'damaged', note: '2 hộp móp' });
    expect(answer.body).toEqual({ adjusted: [{ productId, stockBefore: 5, stock: 3 }], skippedCount: 0 });
    await adjust({ items: [{ productId, expectedStock: 3 }], correction: { mode: 'add', value: 1 }, reason: 'found' });
    expect((await product(productId)).stock).toBe(4);
    const { body } = (await get(`products/${productId}/stock-adjustments`)) as { body: { id: number }[] };
    expect(body).toMatchObject([
      { stockBefore: 3, stockAfter: 4, reason: 'found', note: null },
      { stockBefore: 5, stockAfter: 3, reason: 'damaged', note: '2 hộp móp', adjustedByName: 'Lê Bảo' },
    ]);
    expect(await movements(productId)).toMatchObject([
      { change: -2, after: 3, cause: 'stock_adjustment', causeId: body[1]!.id },
      { change: 1, after: 4 },
    ]);
  });

  it('corrects all products or none and skips what is already right', async () => {
    const [a, b] = [await addProduct(sequelize, { stock: 3 }), await addProduct(sequelize, { stock: 0 })];
    const items = [
      { productId: b, expectedStock: 0 },
      { productId: a, expectedStock: 3 },
    ];
    const below = await adjust({ items, correction: { mode: 'add', value: -1 } });
    expect(below.status).toBe(409);
    expect(below.body).toMatchObject({ reason: 'STOCK_RANGE' });
    expect((await product(a)).stock).toBe(3);
    expect((await adjust({ items })).body).toEqual({
      adjusted: [{ productId: b, stockBefore: 0, stock: 3 }],
      skippedCount: 1,
    });
  });

  it('lets one of several admins win who saw the same stock', async () => {
    const productId = await addProduct(sequelize, { stock: 5 });
    const items = [{ productId, expectedStock: 5 }];
    const answers = await Promise.all(
      Array.from({ length: 15 }, () => adjust({ items, correction: { mode: 'add', value: 1 } })),
    );
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(1);
    expect((await product(productId)).stock).toBe(6);
  });

  it('refuses a wrong correction', async () => {
    const productId = await addProduct(sequelize, { stock: 3 });
    const items = [{ productId, expectedStock: 3 }];
    expect((await adjust({ items })).body).toMatchObject({ reason: 'STOCK_UNCHANGED' });
    expect((await adjust({ items: [{ productId: 999_999, expectedStock: 1 }] })).status).toBe(404);
    for (const wrong of [
      { items: [] },
      { items: [...items, ...items] },
      { items, reason: 'mood' },
      { items, reason: 'other', note: 'x' },
      { items, correction: { mode: 'set', value: -1 } },
      { items, correction: { mode: 'set', value: 100_001 } },
      { items, correction: { mode: 'add', value: 0 } },
    ])
      expect((await adjust(wrong)).status).toBe(400);
  });
});

it('lets staff read and only an admin change', async () => {
  const id = await addSupplier();
  const reads = ['suppliers', 'suppliers/options', 'stock-imports', 'products/1/stock-adjustments'];
  for (const path of reads) {
    expect((await get(path)).status).toBe(200);
    expect((await get(path, customer)).status).toBe(403);
    expect((await get(path, {})).status).toBe(401);
  }
  for (const [person, status] of [
    [staff, 403],
    [customer, 403],
    [{}, 401],
  ] as const) {
    for (const path of ['suppliers', 'stock-imports', 'stock-adjustments'])
      expect((await post(path, {}, person)).status).toBe(status);
    expect((await http().put(`/api/v1/admin/suppliers/${id}`).set(person).send({ name: 'A' })).status).toBe(status);
    expect((await http().delete(`/api/v1/admin/suppliers/${id}`).set(person)).status).toBe(status);
    expect((await get(`stock-imports/${id}`, person)).status).toBe(person === staff ? 404 : status);
  }
});

describe('units in another condition', () => {
  let familyId: number;
  beforeAll(async () => {
    familyId = await insertRow(sequelize, 'products.model_family', {
      identity_key: randomUUID(),
      name: 'RX-78-2',
      brand_name: 'Bandai',
      identity: '{}',
      created_at: new Date(),
      updated_at: new Date(),
    });
  });
  const pair = async (from: object = {}, to: object = {}) => ({
    fromProductId: await addReceivable({ model_family_id: familyId, ...from }),
    toProductId: await addReceivable({ model_family_id: familyId, stock: 0, import_price_vnd: 1, ...to }),
  });
  const transfer = (body: object, key?: string, person = admin) =>
    post('stock-transfers', { quantity: 2, reason: 'Hộp móp', ...body }, person, key);

  it('move with their cost, once for one request', async () => {
    const products = await pair();
    const key = randomUUID();
    expect((await transfer(products, key)).status).toBe(204);
    expect((await transfer(products, key)).status).toBe(204);
    // Also without the store of the answers, such as after a crash.
    const again = { ...products, quantity: 2, reason: 'Hộp móp' };
    await app.get(CommandBus).execute(new TransferStockCommand(again, 9, key));
    await expect(
      app.get(CommandBus).execute(new TransferStockCommand({ ...again, quantity: 1 }, 9, key)),
    ).rejects.toThrow('another transfer');
    expect(await product(products.fromProductId)).toEqual({ stock: 3, cost: 500_000 });
    expect(await product(products.toProductId)).toEqual({ stock: 2, cost: 500_000 });
    expect(await movements(products.fromProductId)).toMatchObject([{ change: -2, after: 3, cause: 'stock_transfer' }]);
    expect(await movements(products.toProductId)).toMatchObject([{ change: 2, after: 2, cause: 'stock_transfer' }]);
  });

  it('are never more than there are, however many admins move them at once', async () => {
    const { fromProductId, toProductId } = await pair();
    const answers = await Promise.all(
      Array.from({ length: 15 }, (_, index) =>
        index % 3
          ? transfer({ fromProductId, toProductId, quantity: 1 })
          : transfer({ fromProductId: toProductId, toProductId: fromProductId, quantity: 1 }),
      ),
    );
    for (const { status } of answers) expect([204, 409]).toContain(status);
    const [from, to] = [await product(fromProductId), await product(toProductId)];
    expect(from.stock + to.stock).toBe(5);
    expect((await transfer({ fromProductId, toProductId, quantity: from.stock + 1 })).body).toMatchObject({
      reason: 'OUT_OF_STOCK',
    });
    expect(await product(fromProductId)).toEqual(from);
  });

  it.each([
    ['another model', { model_family_id: null }, 'NOT_THE_SAME_MODEL'],
    ['a product nobody sorted', { combination_key: null }, 'NOT_THE_SAME_MODEL'],
    ['a product that waits for its review', { catalog_review_required: true }, 'NOT_THE_SAME_MODEL'],
    ['a product of a partner', { partner_id: 7 }, 'NOT_THE_SAME_MODEL'],
    ['a product that is held back', { inventory_status: 'quarantine' }, 'PRODUCT_NOT_RECEIVABLE'],
  ])('do not move to or from %s', async (_, columns, reason) => {
    for (const products of [await pair({}, columns), await pair(columns)]) {
      const { status, body } = (await transfer(products)) as { status: number; body: object };
      expect([status, body]).toMatchObject([409, { reason }]);
      expect((await product(products.fromProductId)).stock).toBe(5);
    }
  });

  it('are moved only by an admin, to another product that exists', async () => {
    const products = await pair();
    expect((await transfer(products, undefined, staff)).status).toBe(403);
    expect((await transfer({ ...products, toProductId: products.fromProductId })).status).toBe(400);
    expect((await transfer({ ...products, reason: ' ' })).status).toBe(400);
    expect((await transfer({ ...products, toProductId: 999_999 })).status).toBe(404);
  });
});

it('distinguishes goods delivered, returned and held, with the price recorded in each order', async () => {
  const kit = await addReceivable({ stock: 0 });
  const another = await addReceivable({ stock: 0 });
  const partner = await addReceivable({ partner_id: 7 });
  const path = `products/${kit}/stock-lots`;
  await http().get(`/api/v1/admin/${path}`).expect(401);
  await get(path, customer).expect(403);
  await get(path, staff).expect(403);
  await get(`products/${partner}/stock-lots`, admin).expect(404);
  const supplierId = await addSupplier({ name: 'Lot history supplier' });
  await post('stock-imports', {
    supplierId,
    items: [
      { productId: kit, quantity: 5, importPriceVnd: 700_000 },
      { productId: another, quantity: 1, importPriceVnd: 800_000 },
    ],
  }).expect(201);
  const shipped = await addOrder(sequelize, [kit], { user_id: null, status: 'DELIVERED' });
  const waiting = await addOrder(sequelize, [kit], { user_id: null, status: 'PROCESSING' });
  const cancelled = await addOrder(sequelize, [kit], { user_id: null, status: 'CANCELLED' });
  const [lot] = await select<{ id: number }>('SELECT id FROM inventory.stock_lot WHERE product_id = :id', kit);
  for (const [quantity, cause, owner, id] of [
    [2, 'order', 'order', shipped.id],
    [-1, 'return_item', 'order', shipped.id],
    [1, 'order', 'order', waiting.id],
    [1, 'order', 'order', cancelled.id],
    [-1, 'order', 'order', cancelled.id],
    [1, 'reservation', 'reservation', 88],
  ] as const) {
    await insertRow(sequelize, 'inventory.stock_lot_use', {
      lot_id: lot!.id,
      quantity,
      cause,
      owner,
      cause_id: id,
      owner_id: id,
    });
  }
  await sequelize.query('UPDATE inventory.stock_lot SET units_left = 2 WHERE id = :id', {
    replacements: { id: lot!.id },
  });
  const reply = await get(path, admin).expect(200);
  expect(reply.body).toMatchObject([
    {
      unitCostVnd: 700_000,
      quantity: 5,
      unitsLeft: 2,
      reservedUnits: 1,
      orders: [
        { orderId: waiting.id, status: 'PROCESSING', unitPriceVnd: 1_000_000, quantity: 1, returned: 0 },
        { orderId: shipped.id, status: 'DELIVERED', unitPriceVnd: 1_000_000, quantity: 1, returned: 1 },
      ],
    },
  ]);
});
