import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type {
  IExplainedMovement,
  IMovementFilter,
  IMovementReader,
} from '../../../application/ports/movement.reader.interface.js';

/** The units of a movement in their lots: out of stock is a positive quantity there. */
const LOT_COST = `
  LEFT JOIN LATERAL (
    SELECT CASE WHEN bool_and(lot.unit_cost_vnd IS NOT NULL)
             THEN round(sum(abs(used.quantity) * lot.unit_cost_vnd::bigint)::numeric / sum(abs(used.quantity)))::integer
           END AS unit_cost_vnd
      FROM inventory.stock_lot_use used JOIN inventory.stock_lot lot ON lot.id = used.lot_id
     WHERE used.cause = movement.cause AND used.cause_id = movement.cause_id AND lot.product_id = movement.product_id
       AND sign(used.quantity) = -sign(movement.quantity_change)
  ) cost ON true`;

@Injectable()
export class MovementReader implements IMovementReader {
  constructor(private readonly sequelize: Sequelize) {}

  async list(
    { productIds, direction, after, before }: IMovementFilter,
    { page, perPage }: IPageRequest,
  ): Promise<IPage<IExplainedMovement>> {
    if (productIds.length === 0) return { items: [], page, perPage, total: 0 };
    const where = [
      'movement.product_id IN (:productIds)',
      ...(direction ? [`movement.quantity_change ${direction === 'in' ? '>' : '<'} 0`] : []),
      ...(after ? ['movement.created_at >= :after'] : []),
      ...(before ? ['movement.created_at < :before'] : []),
    ].join(' AND ');
    const replacements = { productIds, after, before, limit: perPage, offset: (page - 1) * perPage };
    const options = { replacements, type: QueryTypes.SELECT } as const;
    const [items, [count]] = await Promise.all([
      this.sequelize.query<IExplainedMovement>(
        `SELECT movement.id, movement.product_id AS "productId", movement.quantity_change AS "quantityChange",
                movement.stock_after - movement.quantity_change AS "stockBefore", movement.stock_after AS "stockAfter",
                movement.cause, movement.cause_id AS "causeId", movement.created_at AS "createdAt",
                adjustment.reason, receipt.source, item.location, coalesce(adjustment.note, receipt.note) AS note,
                coalesce(adjustment.adjusted_by_user_id, receipt.created_by_user_id) AS "actorUserId",
                coalesce(nullif(item.import_price_vnd, 0), cost.unit_cost_vnd) AS "unitCostVnd"
           FROM inventory.stock_movement movement
           LEFT JOIN inventory.stock_adjustment adjustment
             ON movement.cause = 'stock_adjustment' AND adjustment.id = movement.cause_id
           LEFT JOIN inventory.stock_import receipt
             ON movement.cause = 'stock_import' AND receipt.id = movement.cause_id
           LEFT JOIN inventory.stock_import_item item
             ON item.stock_import_id = receipt.id AND item.product_id = movement.product_id
           ${LOT_COST}
          WHERE ${where}
          ORDER BY movement.id DESC LIMIT :limit OFFSET :offset`,
        options,
      ),
      this.sequelize.query<{ total: number }>(
        `SELECT count(*)::integer AS total FROM inventory.stock_movement movement WHERE ${where}`,
        options,
      ),
    ]);
    return { items, page, perPage, total: count?.total ?? 0 };
  }

  async heldUnits(productIds: readonly number[]): Promise<ReadonlyMap<number, number>> {
    if (productIds.length === 0) return new Map();
    const rows = await this.sequelize.query<{ productId: number; units: number }>(
      `SELECT lot.product_id AS "productId", sum(used.quantity)::integer AS units
         FROM inventory.stock_lot_use used JOIN inventory.stock_lot lot ON lot.id = used.lot_id
        WHERE lot.product_id IN (:productIds) AND used.owner IN ('checkout_session', 'reservation')
        GROUP BY lot.product_id HAVING sum(used.quantity) > 0`,
      { replacements: { productIds }, type: QueryTypes.SELECT },
    );
    return new Map(rows.map(({ productId, units }) => [productId, units]));
  }
}
