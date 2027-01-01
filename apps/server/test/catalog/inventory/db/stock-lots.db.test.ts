import { randomUUID } from 'node:crypto';
import { CommandBus } from '@nestjs/cqrs';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ReceiveStockCommand } from '#modules/catalog/inventory/application/commands/receive-stock/receive-stock.command.js';
import { TransferStockCommand } from '#modules/catalog/inventory/application/commands/transfer-stock/transfer-stock.command.js';
import { type IStockCause, StockFacade } from '#modules/catalog/inventory/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let stock: StockFacade;
let supplierId: number;
const url = '/api/v1/admin/policies/stock-cost/approval';
const change = (method: string, expectedVersion: number, role: 'ADMIN' | 'STAFF' = 'ADMIN') =>
  request(app.getHttpServer())
    .post(url)
    .set(signedInAs({ userId: 9, role, scopes: ['finance', 'compliance'] }))
    .send({ settings: { method }, expectedVersion, reason: 'Stock valuation', isConfirmed: true });
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  stock = app.get(StockFacade);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     VALUES (9, '9@test.example', '-', 'Bảo', 'Lê', now(), now())`,
  );
  await sequelize.query(
    `INSERT INTO marketplace.partner_profile
       (id, user_id, request_key, request_digest, application, current_evidence_ids, created_at, updated_at)
     VALUES (7, 9, '-', '-', '{}', '[]', now(), now())`,
  );
  const saved = { created_at: new Date(), updated_at: new Date() };
  await change('FIFO', 0).expect(201);
  supplierId = await insertRow(sequelize, 'inventory.supplier', { ...saved, name: 'Bandai Spirits' });
});
afterAll(() => app.close());

const run = <T>(work: (transaction: ITransaction) => Promise<T>): Promise<T> =>
  app.get<IUnitOfWork>(UNIT_OF_WORK).run(work);

const addKit = (columns: object = {}) =>
  addProduct(sequelize, { stock: 0, import_price_vnd: 0, combination_key: randomUUID(), ...columns });
const receive = (productId: number, quantity: number, importPriceVnd: number) =>
  app
    .get(CommandBus)
    .execute(
      new ReceiveStockCommand(
        { supplierId, source: null, note: null, items: [{ productId, quantity, importPriceVnd, location: null }] },
        9,
        randomUUID(),
      ),
    );
let lastOrder = 0;
const order = (): IStockCause => ({ type: 'order', id: (lastOrder += 1) });
const take = (productId: number, quantity: number, cause = order()) =>
  run(async (transaction) => {
    await stock.take([{ productId, quantity }], cause, transaction);
    return cause;
  });
const giveBack = (productId: number, quantity: number, cause: IStockCause, owner = cause) =>
  run((transaction) => stock.giveBack([{ productId, quantity }], cause, transaction, owner));
const costOf = async ({ id }: IStockCause) => (await stock.costsOfOrders([id])).map(({ costVnd }) => costVnd);
/** The units left and what one of them cost, the oldest first. */
const lots = async (productId: number) =>
  (
    await sequelize.query<{ left: number; cost: number | null }>(
      `SELECT units_left AS left, unit_cost_vnd AS cost FROM inventory.stock_lot
        WHERE product_id = :productId AND units_left > 0 ORDER BY received_at, id`,
      { replacements: { productId }, type: QueryTypes.SELECT },
    )
  ).map(({ left, cost }) => [left, cost]);

describe('the cost of an order', () => {
  it('is that of the oldest units, also when they came in at two prices', async () => {
    const kit = await addKit();
    await receive(kit, 2, 800_000);
    await receive(kit, 3, 900_000);
    const [first, second] = [await take(kit, 1), await take(kit, 2)];
    expect([await costOf(first), await costOf(second)]).toEqual([[800_000], [1_700_000]]);
    expect(await lots(kit)).toEqual([[2, 900_000]]);
  });

  it('is forgotten when the order is cancelled, and its units are the oldest again', async () => {
    const kit = await addKit();
    await receive(kit, 1, 800_000);
    await receive(kit, 1, 900_000);
    const cancelled = await take(kit, 2);
    await giveBack(kit, 2, cancelled);
    expect(await costOf(cancelled)).toEqual([]);
    expect(await lots(kit)).toEqual([
      [1, 800_000],
      [1, 900_000],
    ]);
    expect(await costOf(await take(kit, 1))).toEqual([800_000]);
  });

  it('stays when goods come back, and they go into the lots of their own order', async () => {
    const kit = await addKit();
    await receive(kit, 1, 800_000);
    await receive(kit, 2, 900_000);
    const [mine] = [await take(kit, 2), await take(kit, 1)];
    // The newest units first, and never the same ones again.
    await giveBack(kit, 1, { type: 'return_item', id: 1 }, mine);
    expect(await lots(kit)).toEqual([[1, 900_000]]);
    await giveBack(kit, 1, { type: 'return_item', id: 2 }, mine);
    expect(await lots(kit)).toEqual([
      [1, 800_000],
      [1, 900_000],
    ]);
    expect(await costOf(mine)).toEqual([1_700_000]);
  });

  it('moves from a hold to its order', async () => {
    const kit = await addKit();
    await receive(kit, 1, 800_000);
    const [hold, placed] = [{ type: 'reservation', id: 1 } as const, order()];
    await take(kit, 1, hold);
    await receive(kit, 1, 900_000);
    await run((transaction) => stock.passOn(hold, placed, transaction));
    expect(await costOf(placed)).toEqual([800_000]);
    // Nothing is left for the hold, so only the order gives its unit back.
    await giveBack(kit, 1, placed);
    expect(await lots(kit)).toEqual([
      [1, 800_000],
      [1, 900_000],
    ]);
  });

  it('is unknown for goods nobody entered a price for, and for those of a partner', async () => {
    const [kit, listed] = [await addKit(), await addKit({ stock: 2, import_price_vnd: 1, partner_id: 7 })];
    await receive(kit, 1, 0);
    expect(await costOf(await take(kit, 1))).toEqual([null]);
    expect(await costOf(await take(listed, 1))).toEqual([]);
    expect(await lots(listed)).toEqual([]);
  });
});

describe('the lots', () => {
  it('begin with the stock from before them, at its latest price', async () => {
    const kit = await addKit({ stock: 2, import_price_vnd: 700_000 });
    await receive(kit, 1, 900_000);
    expect(await lots(kit)).toEqual([
      [2, 700_000],
      [1, 900_000],
    ]);
  });

  it('have one for each unit of a customer', async () => {
    const kit = await addKit({ stock: 1, import_price_vnd: 700_000, image_url: '/uploads/1.webp' });
    const unit = { source: { type: 'buyback', id: 1 }, productId: kit, unitCostVnd: 650_000 } as const;
    await run((transaction) => stock.takeInUnit({ ...unit, ownershipReference: null }, transaction));
    expect(await lots(kit)).toEqual([
      [1, 700_000],
      [1, 650_000],
    ]);
  });

  it('keep their cost and their age in another condition', async () => {
    const family = await insertRow(sequelize, 'products.model_family', {
      ...{ identity_key: randomUUID(), name: 'RX-78-2', brand_name: 'Bandai' },
      ...{ created_at: new Date(), updated_at: new Date() },
    });
    const [sealed, dented] = [await addKit({ model_family_id: family }), await addKit({ model_family_id: family })];
    await receive(sealed, 1, 800_000);
    await receive(dented, 1, 600_000);
    await receive(sealed, 2, 900_000);
    const transfer = { fromProductId: sealed, toProductId: dented, quantity: 2, reason: 'Hộp móp' };
    await app.get(CommandBus).execute(new TransferStockCommand(transfer, 9, randomUUID()));
    expect(await lots(sealed)).toEqual([[1, 900_000]]);
    expect(await lots(dented)).toEqual([
      [1, 800_000],
      [1, 600_000],
      [1, 900_000],
    ]);
  });

  it('follow a count: the oldest units are missing, found ones cost the latest price', async () => {
    const kit = await addKit();
    await receive(kit, 1, 800_000);
    await receive(kit, 1, 900_000);
    const count = (expectedStock: number, counted: number) => {
      const why = { reason: 'count', note: null, adjustedByUserId: 9 } as const;
      return run((transaction) =>
        stock.correct({ ...why, productId: kit, expectedStock, stock: counted }, transaction),
      );
    };
    await count(2, 1);
    expect(await lots(kit)).toEqual([[1, 900_000]]);
    await count(1, 3);
    expect(await lots(kit)).toEqual([
      [1, 900_000],
      [2, 900_000],
    ]);
  });

  it('hold exactly the stock after many buyers at once', async () => {
    const kit = await addKit();
    await receive(kit, 7, 800_000);
    await receive(kit, 7, 900_000);
    const answers = await Promise.allSettled(
      Array.from({ length: 12 }, async (_, index) => {
        const placed = await take(kit, (index % 2) + 1);
        if (index % 3 === 0) await giveBack(kit, (index % 2) + 1, placed);
      }),
    );
    expect(answers.some(({ status }) => status === 'fulfilled')).toBe(true);
    const [row] = await sequelize.query<{ stock: number; left: number }>(
      `SELECT stock, (SELECT sum(units_left)::integer FROM inventory.stock_lot WHERE product_id = product.id) AS left
         FROM products.product WHERE id = :kit`,
      { replacements: { kit }, type: QueryTypes.SELECT },
    );
    expect(row!.left).toBe(row!.stock);
  });

  it('never change their price, and their uses are never changed', async () => {
    const kit = await addKit();
    await receive(kit, 2, 800_000);
    await take(kit, 1);
    await expect(sequelize.query('UPDATE inventory.stock_lot SET unit_cost_vnd = 1')).rejects.toThrow('units left');
    await expect(sequelize.query('DELETE FROM inventory.stock_lot_use')).rejects.toThrow('append-only');
  });
});

it('only lets an admin change future allocations, preserving old holds and returning to FIFO', async () => {
  await request(app.getHttpServer()).post(url).expect(401);
  await change('HIFO', 1, 'STAFF').expect(403);
  await change('LIFO', 1).expect(400);
  const kit = await addKit();
  await receive(kit, 3, 700_000);
  await receive(kit, 1, 900_000);
  await receive(kit, 2, 800_000);
  const hold = await take(kit, 1, { type: 'reservation', id: 345 });
  await change('HIFO', 1).expect(201);
  await change('FIFO', 1).expect(409);
  const placed = order();
  await run((transaction) => stock.passOn(hold, placed, transaction));
  expect(await costOf(placed)).toEqual([700_000]);
  const expensive = await take(kit, 2);
  expect(await costOf(expensive)).toEqual([1_700_000]);
  expect(await lots(kit)).toEqual([
    [2, 700_000],
    [1, 800_000],
  ]);
  await change('FIFO', 2).expect(201);
  expect(await costOf(expensive)).toEqual([1_700_000]);
  await giveBack(kit, 2, expensive);
  expect(await lots(kit)).toEqual([
    [2, 700_000],
    [1, 900_000],
    [2, 800_000],
  ]);
  expect(await costOf(await take(kit, 1))).toEqual([700_000]);
});
