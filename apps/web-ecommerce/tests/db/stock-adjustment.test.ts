import crypto from 'node:crypto';
import { Op } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';
import { seedTestDatabase } from './support/testDb';
import StockAdjustmentService from '../../src/core/server/services/catalog/StockAdjustmentService';
import ProductModel from '../../src/core/server/database/client/models/Product.Model';
import CatalogIntakeModel from '../../src/core/server/database/client/models/CatalogIntake.Model';
import UserModel from '../../src/core/server/database/internal/models/User.Model';

// Owner request 2026-12-12: correct stock without a receipt or an order, with a reason, in the stock ledger.
describe('stock adjustment without a receipt or an order', () => {
  let db: Sequelize, product: ProductModel, adminId: number, userId: number;
  const service = new StockAdjustmentService();
  const adjust = (data: Record<string, unknown>, actor = adminId) =>
    service.adjust(actor, product.id, { requestKey: crypto.randomUUID(), ...data });

  beforeAll(async () => {
    db = await seedTestDatabase();
    product = (await ProductModel.findOne({
      where: { partnerId: null, isArchived: false },
      order: [['id', 'ASC']],
    }))!;
    await product.update({ stock: 5 });
    adminId = (await UserModel.findOne({ where: { role: 'ADMIN', isActive: true } }))!.id;
    userId = (await UserModel.findOne({ where: { role: 'USER', isActive: true } }))!.id;
  }, 600_000);
  afterAll(() => db?.close());

  it('lets an admin set the counted quantity with a reason, recorded once in the stock ledger', async () => {
    const requestKey = crypto.randomUUID();
    const body = { newStock: 3, expectedStock: 5, reason: 'damaged', note: '2 hộp móp', requestKey };
    expect(await service.adjust(adminId, product.id, body)).toMatchObject({ stock: 3, delta: -2, replayed: false });
    // A retried click changes nothing twice; the same key cannot be reused for something else.
    expect(await service.adjust(adminId, product.id, body)).toMatchObject({ stock: 3, replayed: true });
    await expect(service.adjust(adminId, product.id, { ...body, newStock: 1 })).rejects.toMatchObject({
      statusCode: 409,
    });
    expect((await product.reload()).stock).toBe(3);
    const rows = await CatalogIntakeModel.findAll({ where: { productId: product.id, sourceType: 'stock_adjustment' } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ quantity: -2, actorUserId: adminId });
    expect(rows[0].snapshot).toMatchObject({ before: 5, after: 3, reason: 'damaged', note: '2 hộp móp' });
    // A unit found again goes up; the history lists both, newest first.
    await adjust({ newStock: 4, expectedStock: 3, reason: 'found' });
    expect((await product.reload()).stock).toBe(4);
    const history = await service.history(product.id);
    expect(history.map((row) => [row.before, row.after, row.reason])).toEqual([
      [3, 4, 'found'],
      [5, 3, 'damaged'],
    ]);
  });

  it('refuses a stale screen, no reason, no change, a negative quantity and anyone but an admin', async () => {
    const current = (await product.reload()).stock;
    await expect(adjust({ newStock: 1, expectedStock: current + 1, reason: 'count' })).rejects.toMatchObject({
      code: 'STOCK_CHANGED',
    });
    await expect(adjust({ newStock: 1, expectedStock: current })).rejects.toMatchObject({
      code: 'STOCK_ADJUSTMENT_REASON',
    });
    await expect(adjust({ newStock: 1, expectedStock: current, reason: 'other', note: 'x' })).rejects.toMatchObject({
      code: 'STOCK_ADJUSTMENT_REASON',
    });
    await expect(adjust({ newStock: current, expectedStock: current, reason: 'count' })).rejects.toMatchObject({
      code: 'STOCK_UNCHANGED',
    });
    await expect(adjust({ newStock: -1, expectedStock: current, reason: 'count' })).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(adjust({ newStock: 0, expectedStock: current, reason: 'count' }, userId)).rejects.toMatchObject({
      statusCode: 403,
    });
    expect((await product.reload()).stock).toBe(current);
  });

  it('leaves a partner listing to its partner', async () => {
    const partnerOwned = await ProductModel.findOne({ where: { partnerId: { [Op.ne]: null } } });
    if (!partnerOwned) return; // the seed may hold no partner listing
    await expect(
      service.adjust(adminId, partnerOwned.id, {
        newStock: partnerOwned.stock + 1,
        expectedStock: partnerOwned.stock,
        reason: 'count',
        requestKey: crypto.randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'STOCK_PARTNER_OWNED' });
  });

  it('adjusts several products at once, all or nothing, once per request key', async () => {
    const [a, b] = await ProductModel.findAll({
      where: { partnerId: null, isArchived: false, id: { [Op.ne]: product.id } },
      order: [['id', 'ASC']],
      limit: 2,
    });
    await a.update({ stock: 3 });
    await b.update({ stock: 0 });
    const items = () => [
      { id: a.id, expectedStock: a.stock },
      { id: b.id, expectedStock: b.stock },
    ];
    // Taking 1 off would leave b below 0: nothing changes.
    await expect(
      service.adjustMany(adminId, {
        mode: 'add',
        value: -1,
        reason: 'lost',
        items: items(),
        requestKey: crypto.randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'STOCK_RANGE' });
    expect((await a.reload()).stock).toBe(3);
    const requestKey = crypto.randomUUID();
    const data = { mode: 'add', value: 2, reason: 'found', items: items(), requestKey };
    expect(await service.adjustMany(adminId, data)).toMatchObject({ updatedCount: 2, replayed: false });
    expect([(await a.reload()).stock, (await b.reload()).stock]).toEqual([5, 2]);
    // A retried click changes nothing twice.
    expect(await service.adjustMany(adminId, data)).toMatchObject({ replayed: true });
    expect([(await a.reload()).stock, (await b.reload()).stock]).toEqual([5, 2]);
    expect(
      await CatalogIntakeModel.count({
        where: { sourceType: 'stock_adjustment', sourceId: { [Op.like]: `${requestKey}:%` } },
      }),
    ).toBe(2);
    // Set: a product already at the target is skipped; a stale screen refuses the whole request.
    expect(
      await service.adjustMany(adminId, {
        mode: 'set',
        value: 5,
        reason: 'count',
        items: items(),
        requestKey: crypto.randomUUID(),
      }),
    ).toMatchObject({ updatedCount: 1, skippedCount: 1 });
    await expect(
      service.adjustMany(adminId, {
        mode: 'set',
        value: 1,
        reason: 'count',
        items: [{ id: a.id, expectedStock: 4 }],
        requestKey: crypto.randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'STOCK_CHANGED' });
    await expect(
      service.adjustMany(userId, {
        mode: 'set',
        value: 1,
        reason: 'count',
        items: items(),
        requestKey: crypto.randomUUID(),
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});
