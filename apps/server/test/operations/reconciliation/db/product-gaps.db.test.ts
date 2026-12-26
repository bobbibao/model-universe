import type { INestApplication } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { ReconciliationFacade } from '#modules/operations/reconciliation/index.js';
import { ShippingCartonModel } from '#modules/sales/shipping/infrastructure/persistence/packing/shipping-carton.model.js';
import { CARTONS } from '#test/fakes/cartons.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { startApi } from '#test/support/test-apps.js';

const BOX = { lengthCm: 30, widthCm: 20, heightCm: 10, weightGram: 500, fragile: false, orientation: 'any' };
const COMPLETE = { packaging: JSON.stringify(BOX) };

let app: INestApplication;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await ShippingCartonModel.bulkCreate(CARTONS.map((carton) => ({ ...carton, isActive: true })));
});
afterAll(() => app.close());
beforeEach(() => sequelize.query('TRUNCATE products.product, notifications.admin_alert CASCADE'));

const check = () => app.get(ReconciliationFacade).checkProducts();
const alerts = () =>
  sequelize.query<{ title: string; content: string; status: string }>(
    'SELECT title, content, status FROM notifications.admin_alert ORDER BY id',
    { type: QueryTypes.SELECT },
  );
const states = async () => (await alerts()).map(({ status }) => status);

it('names everything that is missing of a product on sale, and sends nobody a message', async () => {
  await addProduct(sequelize, { ...COMPLETE, name: 'Complete' });
  await addProduct(sequelize, { ...COMPLETE, name: 'Sold out', stock: 0, import_price_vnd: 0 });
  const id = await addProduct(sequelize, {
    ...{ sku: 'KIT-1', name: 'New kit', import_price_vnd: 0, list_price_verified: false },
  });
  await check();
  const [alert, ...others] = await alerts();
  expect(others).toEqual([]);
  expect(alert).toMatchObject({ title: 'Sản phẩm cần bổ sung dữ liệu: New kit', status: 'open' });
  expect(alert!.content.split('\n').map((line) => line.split(/[:.]/)[0])).toEqual([
    `#${id} · SKU KIT-1`,
    '• Thiếu giá vốn (giá nhập)',
    '• Giá bán chưa được duyệt',
    '• Chưa nhập kích thước đóng gói',
  ]);
  expect(
    await sequelize.query('SELECT 1 FROM notifications.notification_delivery', { type: QueryTypes.SELECT }),
  ).toEqual([]);
});

it('sees a price without profit and a box that fits no carton', async () => {
  await addProduct(sequelize, { ...COMPLETE, import_price_vnd: 1_000_000 });
  await addProduct(sequelize, { ...COMPLETE, packaging: JSON.stringify({ ...BOX, lengthCm: 500 }) });
  await check();
  expect((await alerts()).map(({ content }) => content.split('• ')[1]!.split(/[:.]/)[0])).toEqual([
    'Giá bán không cao hơn giá vốn',
    'Kích thước hộp lớn hơn mọi thùng carton đang dùng',
  ]);
});

it('ends by itself, comes back with the problem, and leaves alone what staff settled', async () => {
  const id = await addProduct(sequelize, { ...COMPLETE, import_price_vnd: 0 });
  const setCost = (costVnd: number) =>
    sequelize.query('UPDATE products.product SET import_price_vnd = :costVnd WHERE id = :id', {
      replacements: { costVnd, id },
    });
  await check();
  await setCost(500_000);
  await check();
  expect(await states()).toEqual(['resolved']);
  await setCost(0);
  await check();
  expect(await states()).toEqual(['open']);

  await sequelize.query(`UPDATE notifications.admin_alert SET status = 'resolved', resolved_by_user_id = 9`);
  await check();
  expect(await states()).toEqual(['resolved']);
  await setCost(2_000_000);
  await check();
  expect(await states()).toEqual(['open']);
});
