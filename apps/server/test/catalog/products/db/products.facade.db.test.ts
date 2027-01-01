import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { type ISaleItem, ProductsFacade } from '#modules/catalog/products/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { startApi } from '#test/support/test-apps.js';

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let products: ProductsFacade;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  products = app.get(ProductsFacade);
});
afterAll(() => app.close());

const addNode = async (key: string, nameVi: string, parentId: number | null = null) => {
  const [row] = await sequelize.query<{ id: number }>(
    `INSERT INTO products.condition_node (parent_id, key, name_vi, name_en, created_at, updated_at)
     VALUES (:parentId, :key, :nameVi, :key, now(), now()) RETURNING id`,
    { replacements: { key, nameVi, parentId }, type: QueryTypes.SELECT },
  );
  return row!.id;
};

it('describes what is sold, with the condition in words', async () => {
  const dented = await addNode('dented-box', 'Móp hộp', await addNode('box', 'Hộp'));
  const id = await addProduct(sequelize, {
    condition: 'preowned',
    condition_node_ids: JSON.stringify([dented]),
    pricing_reference_member_vnd: 900_000,
  });
  const items = await products.findSaleItems([id, 999_999]);
  expect([...items.keys()]).toEqual([id]);
  expect(items.get(id)).toMatchObject({
    name: 'RX-78-2',
    partnerId: null,
    listPriceVnd: 1_000_000,
    sellingPriceVnd: 900_000,
    importPriceVnd: 500_000,
    stock: 5,
    isSellable: true,
    condition: 'preowned',
    itemType: 'preowned',
    conditionLabels: ['Hộp / Móp hộp'],
    packaging: null,
  } satisfies Partial<ISaleItem>);
  expect(await products.findSaleItems([])).toEqual(new Map());
});

it.each([
  { is_archived: true },
  { inventory_status: 'quarantine' },
  { listing_status: 'review' },
  { catalog_canonical_id: 'another' },
])('does not sell a product with %o', async (state) => {
  const columns =
    'catalog_canonical_id' in state ? { catalog_canonical_id: await addProduct(sequelize) } : (state as object);
  const id = await addProduct(sequelize, { ...columns });
  expect((await products.findSaleItems([id])).get(id)).toMatchObject({ isSellable: false });
});

it('keeps locked products as they are until the transaction ends', async () => {
  const id = await addProduct(sequelize);
  const unitOfWork = app.get<IUnitOfWork>(UNIT_OF_WORK);
  let isChanged = false;
  let change: Promise<unknown> | undefined;
  await unitOfWork.run(async (transaction) => {
    await products.lockSaleItems([id], transaction);
    change = sequelize
      .query('UPDATE products.product SET price_vnd = 1 WHERE id = :id', { replacements: { id } })
      .then(() => (isChanged = true));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(isChanged).toBe(false);
  });
  await change;
  expect((await products.findSaleItems([id])).get(id)).toMatchObject({ listPriceVnd: 1 });
});
