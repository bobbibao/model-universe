import type { Transaction } from 'sequelize';
import DatabaseProvider from '../../database/Database.Provider';
import ProductModel from '../../database/client/models/Product.Model';
import CatalogIntakeModel from '../../database/client/models/CatalogIntake.Model';
import UserModel from '../../database/internal/models/User.Model';
import HttpError from '../../../../shared/server/utils/HttpError';
import { MAX_PRODUCT_BULK } from '../../../../shared/product-bulk';
import { STOCK_ADJUSTMENT_REASONS, type StockAdjustmentReason } from '../../../../shared/stock-adjustment';

const SOURCE_TYPE = 'stock_adjustment';
const MAX_STOCK = 100_000;

// A stock correction without a receipt or an order (owner request 2026-12-12): after a count, a damaged or lost unit,
// a unit found again, a display or gift unit, or an earlier entry mistake. An admin sets the quantity actually
// available for sale; the change is one append-only row in the stock ledger (catalog_intake) with the before and after
// quantities, the reason and who made it. Stale screens are refused (expectedStock) and a retried click changes nothing
// twice (requestKey). Partner listings keep their own stock.
type Reason = { reason: StockAdjustmentReason; note: string };
export type BulkStockMode = 'set' | 'add';
export const MAX_BULK_STOCK_ITEMS = MAX_PRODUCT_BULK;

const parseReason = (data: Record<string, unknown>): Reason => {
  const reason = data.reason as StockAdjustmentReason,
    note = String(data.note ?? '').trim();
  if (!STOCK_ADJUSTMENT_REASONS.includes(reason))
    throw HttpError.badRequest('Choose why the stock changes.', undefined, 'STOCK_ADJUSTMENT_REASON');
  if (note.length > 500 || (reason === 'other' && note.length < 5))
    throw HttpError.badRequest('Describe the reason (5 to 500 characters).', undefined, 'STOCK_ADJUSTMENT_REASON');
  return { reason, note };
};
const parseRequestKey = (data: Record<string, unknown>) => {
  const requestKey = String(data.requestKey ?? '');
  if (!/^[a-f0-9-]{36}$/i.test(requestKey)) throw HttpError.badRequest('Invalid request key.');
  return requestKey;
};
const assertStock = (value: unknown, which: 'counted' | 'new' = 'counted') => {
  if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > MAX_STOCK)
    throw HttpError.badRequest(
      which === 'new'
        ? `Enter the new quantity as a whole number from 0 to ${MAX_STOCK}.`
        : `Enter the counted quantity as a whole number from 0 to ${MAX_STOCK}.`,
      undefined,
      'STOCK_RANGE',
    );
  return value as number;
};

export default class StockAdjustmentService {
  async adjust(actorUserId: number, productId: number, data: Record<string, unknown>) {
    const newStock = assertStock(data.newStock);
    const expectedStock = data.expectedStock;
    if (!Number.isSafeInteger(expectedStock)) throw HttpError.badRequest('Reload the product before adjusting stock.');
    const why = parseReason(data);
    const requestKey = parseRequestKey(data);
    return DatabaseProvider.getInstance().transaction(async (transaction) => {
      await this.assertAdmin(actorUserId, transaction);
      const previous = await CatalogIntakeModel.findOne({
        where: { sourceType: SOURCE_TYPE, sourceId: requestKey },
        transaction,
      });
      if (previous) {
        if (
          previous.productId !== productId ||
          previous.actorUserId !== actorUserId ||
          previous.snapshot.after !== newStock ||
          previous.snapshot.reason !== why.reason
        )
          throw HttpError.conflict('This request key was used for another adjustment.');
        return { productId, stock: newStock, delta: previous.quantity, replayed: true };
      }
      const product = await this.lockedProduct(productId, expectedStock as number, transaction);
      const delta = newStock - product.stock;
      if (delta === 0) throw HttpError.badRequest('The quantity is unchanged.', undefined, 'STOCK_UNCHANGED');
      await this.record(product, newStock, why, actorUserId, requestKey, transaction);
      return { productId, stock: newStock, delta, replayed: false };
    });
  }

  // The same correction on several products at once (bulk update in the catalog): every product is set to one
  // quantity ('set') or moved by the same amount ('add', negative to take off). All or nothing: one stale or
  // out-of-range product refuses the whole request. Products already at the target are skipped. Each change is its
  // own ledger row keyed by the request key and the product, so a retried click changes nothing twice.
  async adjustMany(actorUserId: number, data: Record<string, unknown>) {
    const mode = data.mode as BulkStockMode;
    if (mode !== 'set' && mode !== 'add') throw HttpError.badRequest('Choose how the stock changes.');
    const value = data.value;
    if (mode === 'set') assertStock(value, 'new');
    else if (!Number.isSafeInteger(value) || value === 0 || Math.abs(value as number) > MAX_STOCK)
      throw HttpError.badRequest('Enter the change as a non-zero whole number.', undefined, 'STOCK_RANGE');
    const why = parseReason(data);
    const requestKey = parseRequestKey(data);
    const raw = Array.isArray(data.items) ? data.items : [];
    const items = raw.map((item) => ({
      id: Number((item as Record<string, unknown>)?.id),
      expectedStock: (item as Record<string, unknown>)?.expectedStock,
    }));
    if (!items.length || items.length > MAX_BULK_STOCK_ITEMS)
      throw HttpError.badRequest(`Select 1 to ${MAX_BULK_STOCK_ITEMS} products.`);
    if (
      items.some((item) => !Number.isSafeInteger(item.id) || !Number.isSafeInteger(item.expectedStock)) ||
      new Set(items.map((item) => item.id)).size !== items.length
    )
      throw HttpError.badRequest('Reload the list before adjusting stock.');
    return DatabaseProvider.getInstance().transaction(async (transaction) => {
      await this.assertAdmin(actorUserId, transaction);
      const replayed = await CatalogIntakeModel.count({
        where: { sourceType: SOURCE_TYPE, sourceId: items.map((item) => `${requestKey}:${item.id}`) },
        transaction,
      });
      if (replayed) return { updatedCount: replayed, skippedCount: items.length - replayed, replayed: true };
      const changes = [];
      for (const item of [...items].sort((a, b) => a.id - b.id)) {
        const product = await this.lockedProduct(item.id, item.expectedStock as number, transaction);
        const target = mode === 'set' ? (value as number) : product.stock + (value as number);
        if (target < 0 || target > MAX_STOCK)
          throw HttpError.conflict(
            `${product.sku || `#${product.id}`} would end at ${target}; stock stays between 0 and ${MAX_STOCK}.`,
            'STOCK_RANGE',
          );
        changes.push({ product, target });
      }
      let updatedCount = 0;
      for (const { product, target } of changes) {
        if (target === product.stock) continue;
        await this.record(product, target, why, actorUserId, `${requestKey}:${product.id}`, transaction);
        updatedCount++;
      }
      return { updatedCount, skippedCount: items.length - updatedCount, replayed: false };
    });
  }

  private async assertAdmin(actorUserId: number, transaction: Transaction) {
    const actor = await UserModel.findByPk(actorUserId, { transaction });
    if (!actor?.isActive || actor.role !== 'ADMIN') throw HttpError.forbidden();
  }

  private async lockedProduct(productId: number, expectedStock: number, transaction: Transaction) {
    const product = await ProductModel.findByPk(productId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!product) throw HttpError.notFound('Không tìm thấy sản phẩm.');
    if (product.partnerId)
      throw HttpError.conflict('A partner manages the stock of its own listing.', 'STOCK_PARTNER_OWNED');
    if (product.stock !== expectedStock)
      throw HttpError.conflict(
        `Available stock of ${product.sku || `#${product.id}`} changed. Reload before recording an inventory correction.`,
        'STOCK_CHANGED',
      );
    return product;
  }

  private async record(
    product: ProductModel,
    newStock: number,
    why: Reason,
    actorUserId: number,
    sourceId: string,
    transaction: Transaction,
  ) {
    await CatalogIntakeModel.create(
      {
        productId: product.id,
        sourceType: SOURCE_TYPE,
        sourceId,
        quantity: newStock - product.stock,
        unitCostVnd: product.importPrice,
        actorUserId,
        snapshot: { before: product.stock, after: newStock, reason: why.reason, note: why.note || null },
      },
      { transaction },
    );
    await product.update({ stock: newStock }, { transaction });
  }

  // The latest corrections of a product, newest first, for the admin's audit trail.
  async history(productId: number) {
    const rows = await CatalogIntakeModel.findAll({
      where: { productId, sourceType: SOURCE_TYPE },
      order: [['id', 'DESC']],
      limit: 20,
    });
    const actors = await UserModel.findAll({
      where: { id: [...new Set(rows.map((row) => row.actorUserId).filter((id): id is number => !!id))] },
      attributes: ['id', 'firstName', 'lastName', 'email'],
    });
    return rows.map((row) => {
      const actor = actors.find((user) => user.id === row.actorUserId);
      return {
        id: row.id,
        delta: row.quantity,
        before: Number(row.snapshot.before),
        after: Number(row.snapshot.after),
        reason: row.snapshot.reason as StockAdjustmentReason,
        note: (row.snapshot.note as string | null) ?? null,
        by: actor ? `${actor.firstName || ''} ${actor.lastName || ''}`.trim() || actor.email : null,
        createdAt: row.createdAt,
      };
    });
  }
}
