import type { Sequelize } from 'sequelize-typescript';
import { seedTestDatabase } from './support/testDb';
import CatalogHealthService, { catalogAlertKey } from '../../src/core/server/services/CatalogHealthService';
import ProductModel from '../../src/core/server/database/client/models/Product.Model';
import AdminAlertModel from '../../src/core/server/database/client/models/AdminAlert.Model';

// Owner request 2026-12-13: product data that will make something fail for a customer is flagged on the admin alerts
// page beforehand (missing cost, a box larger than every carton, ...), and the flag clears itself once fixed.
describe('catalog health alerts', () => {
  let db: Sequelize, product: ProductModel;
  const service = new CatalogHealthService();
  const alert = () => AdminAlertModel.findOne({ where: { dedupeKey: catalogAlertKey(product.id) } });

  beforeAll(async () => {
    db = await seedTestDatabase();
    product = (await ProductModel.findOne({
      where: { partnerId: null, isArchived: false },
      order: [['id', 'ASC']],
    }))!;
  }, 600_000);
  afterAll(() => db?.close());

  it('flags missing cost and an oversize box on one quiet alert, and resolves it once both are fixed', async () => {
    const importPrice = product.importPrice;
    await product.update({
      stock: 2,
      importPrice: 0,
      packaging: { lengthCm: 400, widthCm: 300, heightCm: 200, weightGram: 2000, fragile: true, orientation: 'flat' },
    });
    await service.check([product.id]);
    const open = (await alert())!;
    expect(open).toMatchObject({ kind: 'catalog_issue', status: 'open', orderId: null });
    expect(open.content).toContain('Thiếu giá vốn');
    expect(open.content).toContain('lớn hơn mọi thùng carton');
    // Quiet: a to-do list, so nothing is queued for Telegram.
    expect(
      await db.query(`SELECT 1 FROM notification_delivery WHERE "sourceType"='admin_alert' AND "sourceId"=${open.id}`, {
        plain: true,
      }),
    ).toBeNull();

    // Re-checking the same problems changes nothing; staff may close it by hand and it stays closed.
    await open.update({ status: 'resolved' });
    await service.check([product.id]);
    expect((await alert())!.status).toBe('resolved');

    // A different set of problems reopens it.
    await product.update({ importPrice: importPrice > 0 ? importPrice : 1000 });
    await service.check([product.id]);
    const reopened = (await alert())!;
    expect(reopened.status).toBe('open');
    expect(reopened.content).not.toContain('Thiếu giá vốn');

    // Fixed: resolved by itself.
    await product.update({
      packaging: { lengthCm: 20, widthCm: 15, heightCm: 8, weightGram: 500, fragile: true, orientation: 'flat' },
      price: Math.max(product.price, product.importPrice + 100_000),
    });
    const left = (await service.problems([await product.reload()])).get(product.id)!;
    expect(left).not.toContain('oversize');
    expect(left).not.toContain('missing_cost');
    await service.check([product.id]);
    const after = (await alert())!;
    // Whatever is still wrong with the seeded data (e.g. an unapproved price) is all that remains.
    if (left.length) expect(after.content).not.toContain('lớn hơn mọi thùng carton');
    else expect(after.status).toBe('resolved');
  });

  it('does not keep an alert open for a product that is sold out', async () => {
    await product.update({ importPrice: 0 });
    await service.check([product.id]);
    expect((await alert())!.status).toBe('open');
    await product.update({ stock: 0 });
    await service.check([product.id]);
    expect((await alert())!.status).toBe('resolved');
  });
});
