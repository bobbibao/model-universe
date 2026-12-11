import DatabaseProvider from '../../database/Database.Provider';
import ProductModel from '../../database/client/models/Product.Model';
import CatalogIntakeModel from '../../database/client/models/CatalogIntake.Model';
import UserModel from '../../database/internal/models/User.Model';
import HttpError from '../../../../shared/server/utils/HttpError';
import { STOCK_ADJUSTMENT_REASONS, type StockAdjustmentReason } from '../../../../shared/stock-adjustment';

const SOURCE_TYPE = 'stock_adjustment';
const MAX_STOCK = 100_000;

// A stock correction without a receipt or an order (owner request 2026-12-12): after a count, a damaged or lost unit,
// a unit found again, a display or gift unit, or an earlier entry mistake. An admin sets the quantity actually
// available for sale; the change is one append-only row in the stock ledger (catalog_intake) with the before and after
// quantities, the reason and who made it. Stale screens are refused (expectedStock) and a retried click changes nothing
// twice (requestKey). Partner listings keep their own stock.
export default class StockAdjustmentService {
  async adjust(actorUserId: number, productId: number, data: Record<string, unknown>) {
    const newStock = data.newStock,
      expectedStock = data.expectedStock,
      reason = data.reason as StockAdjustmentReason,
      note = String(data.note ?? '').trim(),
      requestKey = String(data.requestKey ?? '');
    if (!Number.isSafeInteger(newStock) || (newStock as number) < 0 || (newStock as number) > MAX_STOCK)
      throw HttpError.badRequest(`Enter the counted quantity as a whole number from 0 to ${MAX_STOCK}.`);
    if (!Number.isSafeInteger(expectedStock)) throw HttpError.badRequest('Reload the product before adjusting stock.');
    if (!STOCK_ADJUSTMENT_REASONS.includes(reason))
      throw HttpError.badRequest('Choose why the stock changes.', undefined, 'STOCK_ADJUSTMENT_REASON');
    if (note.length > 500 || (reason === 'other' && note.length < 5))
      throw HttpError.badRequest('Describe the reason (5 to 500 characters).', undefined, 'STOCK_ADJUSTMENT_REASON');
    if (!/^[a-f0-9-]{36}$/i.test(requestKey)) throw HttpError.badRequest('Invalid request key.');
    return DatabaseProvider.getInstance().transaction(async (transaction) => {
      const actor = await UserModel.findByPk(actorUserId, { transaction });
      if (!actor?.isActive || actor.role !== 'ADMIN') throw HttpError.forbidden();
      const previous = await CatalogIntakeModel.findOne({
        where: { sourceType: SOURCE_TYPE, sourceId: requestKey },
        transaction,
      });
      if (previous) {
        if (
          previous.productId !== productId ||
          previous.actorUserId !== actorUserId ||
          previous.snapshot.after !== newStock ||
          previous.snapshot.reason !== reason
        )
          throw HttpError.conflict('This request key was used for another adjustment.');
        return { productId, stock: newStock as number, delta: previous.quantity, replayed: true };
      }
      const product = await ProductModel.findByPk(productId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!product) throw HttpError.notFound('Không tìm thấy sản phẩm.');
      if (product.partnerId)
        throw HttpError.conflict('A partner manages the stock of its own listing.', 'STOCK_PARTNER_OWNED');
      if (product.stock !== expectedStock)
        throw HttpError.conflict(
          'Available stock changed. Reload before recording an inventory correction.',
          'STOCK_CHANGED',
        );
      const delta = (newStock as number) - product.stock;
      if (delta === 0) throw HttpError.badRequest('The quantity is unchanged.', undefined, 'STOCK_UNCHANGED');
      await CatalogIntakeModel.create(
        {
          productId,
          sourceType: SOURCE_TYPE,
          sourceId: requestKey,
          quantity: delta,
          unitCostVnd: product.importPrice,
          actorUserId,
          snapshot: { before: product.stock, after: newStock, reason, note: note || null },
        },
        { transaction },
      );
      await product.update({ stock: newStock as number }, { transaction });
      return { productId, stock: newStock as number, delta, replayed: false };
    });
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
