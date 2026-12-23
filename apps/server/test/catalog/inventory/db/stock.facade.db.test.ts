import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { type IStockCause, type IStockItem, OutOfStockError, StockFacade } from '#modules/catalog/inventory/index.js';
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
