import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import {
  type IStockCause,
  type IStockItem,
  type IUnitSource,
  OutOfStockError,
  StockFacade,
} from '#modules/catalog/inventory/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { startApi } from '#test/support/test-apps.js';

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let stock: StockFacade;
let unitOfWork: IUnitOfWork;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  stock = app.get(StockFacade);
  unitOfWork = app.get<IUnitOfWork>(UNIT_OF_WORK);
});
afterAll(() => app.close());

const order = (id: number): IStockCause => ({ type: 'order', id });
const unit = (id: number, productId: number, unitCostVnd = 700_000, type: IUnitSource['type'] = 'buyback') => ({
  source: { type, id },
  productId,
  unitCostVnd,
  ownershipReference: type === 'pawn' ? 'HD-1' : null,
});
const takeIn = (receipt: ReturnType<typeof unit>) =>
  unitOfWork.run((transaction) => stock.takeInUnit(receipt, transaction));
const take = (orderId: number, ...items: IStockItem[]) =>
  unitOfWork.run((transaction) => stock.take(items, order(orderId), transaction));
const product = async (id: number) => {
  const [row] = await sequelize.query<{ stock: number; sold: number }>(
    'SELECT stock, sold FROM products.product WHERE id = :id',
    { replacements: { id }, type: QueryTypes.SELECT },
  );
  return row!;
};
const movements = (id: number) =>
  sequelize.query(
    `SELECT quantity_change AS "change", stock_after AS "after", cause, cause_id AS "causeId"
     FROM inventory.stock_movement WHERE product_id = :id ORDER BY id`,
    { replacements: { id }, type: QueryTypes.SELECT },
  );

describe('many buyers at once', () => {
  it('sells the last unit to exactly one of them', async () => {
    // Again and again: a race that is lost only now and then must not pass.
    for (let round = 0; round < 20; round += 1) {
      const productId = await addProduct(sequelize, { stock: 1 });
      const buyers = await Promise.allSettled(
        Array.from({ length: 10 }, (_, index) => take(index + 1, { productId, quantity: 1 })),
      );
      const refused = buyers.filter((buyer) => buyer.status === 'rejected');
      expect(refused).toHaveLength(9);
      for (const { reason } of refused) expect(reason).toEqual(new OutOfStockError(productId));
      expect(await product(productId)).toMatchObject({ stock: 0 });
      expect(await movements(productId)).toHaveLength(1);
    }
  });

  it('never sells more than there is when they want different quantities', async () => {
    const productId = await addProduct(sequelize, { stock: 10 });
    const quantities = Array.from({ length: 20 }, (_, index) => (index % 3) + 1);
    const buyers = await Promise.allSettled(
      quantities.map((quantity, index) => take(100 + index, { productId, quantity })),
    );
    const taken = quantities.reduce(
      (sum, quantity, index) => sum + (buyers[index]!.status === 'fulfilled' ? quantity : 0),
      0,
    );
    expect(taken).toBeGreaterThan(7);
    expect(await product(productId)).toMatchObject({ stock: 10 - taken });
  });

  it('does not deadlock when they take the same products in another order', async () => {
    const [a, b] = [await addProduct(sequelize, { stock: 40 }), await addProduct(sequelize, { stock: 40 })];
    const items = [
      { productId: a, quantity: 1 },
      { productId: b, quantity: 1 },
    ];
    await Promise.all(
      Array.from({ length: 40 }, (_, index) => take(200 + index, ...(index % 2 ? items : items.toReversed()))),
    );
    expect([await product(a), await product(b)]).toMatchObject([{ stock: 0 }, { stock: 0 }]);
  });
});

describe('one change', () => {
  it('takes everything or nothing', async () => {
    const [plenty, last] = [await addProduct(sequelize), await addProduct(sequelize, { stock: 1 })];
    await expect(take(300, { productId: plenty, quantity: 2 }, { productId: last, quantity: 2 })).rejects.toThrow();
    expect([await product(plenty), await product(last)]).toMatchObject([{ stock: 5 }, { stock: 1 }]);
    expect(await movements(plenty)).toEqual([]);
  });

  it('refuses a product that does not exist', async () => {
    await expect(take(301, { productId: 999_999, quantity: 1 })).rejects.toMatchObject({ reason: 'OUT_OF_STOCK' });
  });

  it('writes the ledger, and a cancelled sale is no longer counted', async () => {
    const productId = await addProduct(sequelize);
    const items = [{ productId, quantity: 2 }];
    await unitOfWork.run(async (transaction) => {
      await stock.take(items, order(302), transaction);
      await stock.recordSold(items, transaction);
    });
    expect(await product(productId)).toEqual({ stock: 3, sold: 2 });
    await unitOfWork.run(async (transaction) => {
      await stock.giveBack(items, order(302), transaction);
      await stock.undoSold([{ productId, quantity: 9 }], transaction);
    });
    expect(await product(productId)).toEqual({ stock: 5, sold: 0 });
    expect(await movements(productId)).toEqual([
      { change: -2, after: 3, cause: 'order', causeId: 302 },
      { change: 2, after: 5, cause: 'order', causeId: 302 },
    ]);
  });
});

describe('a unit of a customer', () => {
  const addVariant = (columns: object = {}) =>
    addProduct(sequelize, { stock: 0, image_url: '/uploads/1.webp', is_archived: true, ...columns });
  const row = async (id: number) => {
    const [found] = await sequelize.query(
      `SELECT stock, import_price_vnd AS cost, is_archived AS "isArchived", ownership_reference AS proof,
              ownership_verified_at IS NOT NULL AS "isProven"
       FROM products.product WHERE id = :id`,
      { replacements: { id }, type: QueryTypes.SELECT },
    );
    return found;
  };

  it('comes in hidden with its cost and its reason, bought or after a pawn', async () => {
    const [bought, pawned] = [await addVariant(), await addVariant()];
    await takeIn(unit(501, bought));
    await takeIn(unit(501, pawned, 900_000, 'pawn'));
    expect(await row(bought)).toEqual({ stock: 1, cost: 700_000, isArchived: true, proof: null, isProven: false });
    expect(await row(pawned)).toEqual({ stock: 1, cost: 900_000, isArchived: true, proof: 'HD-1', isProven: true });
    expect(await movements(bought)).toEqual([{ change: 1, after: 1, cause: 'buyback', causeId: 501 }]);
    expect(await movements(pawned)).toEqual([{ change: 1, after: 1, cause: 'pawn', causeId: 501 }]);
    const found = await unitOfWork.run((transaction) => stock.findUnit({ type: 'pawn', id: 501 }, transaction));
    expect(found).toBe(pawned);
    expect(await unitOfWork.run((transaction) => stock.findUnit({ type: 'pawn', id: 1 }, transaction))).toBeNull();
  });

  it('comes in once, sent again or several times at once, and keeps a newer cost', async () => {
    const productId = await addVariant();
    await Promise.all(Array.from({ length: 8 }, () => takeIn(unit(502, productId))));
    await takeIn(unit(503, productId, 650_000));
    await takeIn(unit(502, productId));
    expect(await row(productId)).toMatchObject({ stock: 2, cost: 650_000 });
  });

  it('is known from before the ledger, so it never comes in again', async () => {
    const [productId, other] = [await addVariant({ stock: 1 }), await addVariant()];
    await sequelize.query(
      `INSERT INTO products.catalog_intake
         (product_id, source_type, source_id, quantity, unit_cost_vnd, created_at, updated_at)
       VALUES (:productId, 'buyback', '508', 1, 700000, now(), now())`,
      { replacements: { productId } },
    );
    const find = (type: 'buyback' | 'pawn') =>
      unitOfWork.run((transaction) => stock.findUnit({ type, id: 508 }, transaction));
    expect(await find('buyback')).toBe(productId);
    expect(await find('pawn')).toBeNull();
    await takeIn(unit(508, productId));
    expect(await row(productId)).toMatchObject({ stock: 1, cost: 500_000 });
    await expect(takeIn(unit(508, other))).rejects.toMatchObject({ reason: 'UNIT_ALREADY_MOVED' });
    expect(await product(other)).toMatchObject({ stock: 0 });
  });

  it('comes in as one product only, also when two are asked for at once', async () => {
    const products = [await addVariant(), await addVariant(), await addVariant(), await addVariant()];
    const answers = await Promise.allSettled(products.map((productId) => takeIn(unit(504, productId))));
    const refused = answers.filter((answer) => answer.status === 'rejected');
    expect(refused).toHaveLength(3);
    for (const { reason } of refused) expect(reason).toMatchObject({ code: 'conflict', reason: 'UNIT_ALREADY_MOVED' });
    const stocks = await Promise.all(products.map(async (id) => (await product(id)).stock));
    expect(stocks.toSorted((a, b) => a - b)).toEqual([0, 0, 0, 1]);
  });

  it.each([
    ['PRODUCT_NOT_RECEIVABLE', { catalog_review_required: true }],
    ['PRODUCT_NOT_RECEIVABLE', { inventory_status: 'quarantine' }],
    ['REAL_PHOTO_REQUIRED', { image_url: '/rx-78-2.webp' }],
  ])('is refused with %s for %j', async (reason, columns) => {
    const productId = await addVariant(columns);
    await expect(takeIn(unit(505, productId))).rejects.toMatchObject({ reason });
    expect(await product(productId)).toMatchObject({ stock: 0 });
    expect(await movements(productId)).toEqual([]);
  });

  it('leaves nothing behind when the caller fails', async () => {
    const productId = await addVariant();
    const failing = unitOfWork.run(async (transaction) => {
      await stock.takeInUnit(unit(506, productId), transaction);
      throw new Error('The request could not be saved.');
    });
    await expect(failing).rejects.toThrow('could not be saved');
    expect(await row(productId)).toMatchObject({ stock: 0, cost: 500_000 });
    await takeIn(unit(506, productId));
    expect(await product(productId)).toMatchObject({ stock: 1 });
  });

  it('is handed over once in a trade', async () => {
    const productId = await addProduct(sequelize, { stock: 5 });
    const handOver = () =>
      unitOfWork.run((transaction) =>
        stock.take([{ productId, quantity: 1 }], { type: 'buyback_trade', id: 507 }, transaction),
      );
    await handOver();
    await expect(handOver()).rejects.toMatchObject({ reason: 'UNIT_ALREADY_MOVED' });
    expect(await product(productId)).toMatchObject({ stock: 4 });
  });
});
