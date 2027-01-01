import { Injectable } from '@nestjs/common';
import { Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  ILotUse,
  IStockLotBalance,
  IStockLotRepository,
} from '../../../application/ports/stock-lot.repository.interface.js';
import type { ICostOfGoods, ILotUnits, IUnitsOfLot } from '../../../domain/stock-lot.js';
import type { IStockCause } from '../../../domain/stock-movement.js';
import { StockLotUseModel } from './stock-lot-use.model.js';
import { StockLotModel } from './stock-lot.model.js';

@Injectable()
export class StockLotRepository implements IStockLotRepository {
  constructor(private readonly sequelize: Sequelize) {}

  listBalances(productId: number): Promise<readonly IStockLotBalance[]> {
    return this.sequelize.query<IStockLotBalance>(
      `WITH selected_lots AS (
         SELECT * FROM inventory.stock_lot WHERE product_id = :productId
       ), balances AS (
         SELECT used.lot_id, used.owner, used.owner_id, sum(used.quantity)::int AS quantity,
                coalesce(-sum(used.quantity) FILTER (WHERE used.cause = 'return_item'), 0)::int AS returned
           FROM inventory.stock_lot_use used JOIN selected_lots lot ON lot.id = used.lot_id
          WHERE used.owner IN ('order', 'reservation', 'checkout_session')
          GROUP BY used.lot_id, used.owner, used.owner_id
       ), orders_by_lot AS (
         SELECT balance.lot_id, jsonb_agg(jsonb_build_object(
                  'orderId', sale.id, 'quantity', balance.quantity, 'returned', balance.returned,
                  'status', sale.status, 'unitPriceVnd', price.unit_price_vnd
                ) ORDER BY sale.id DESC) AS items
           FROM balances balance JOIN orders."order" sale ON balance.owner = 'order' AND sale.id = balance.owner_id
           LEFT JOIN LATERAL (
             SELECT CASE WHEN min(unit_price_vnd) = max(unit_price_vnd) THEN min(unit_price_vnd) END AS unit_price_vnd
               FROM orders.order_item WHERE order_id = sale.id AND product_id = :productId
           ) price ON true
          WHERE sale.status IN ('PROCESSING', 'SHIPPED', 'DELIVERED')
            AND (balance.quantity > 0 OR balance.returned > 0)
          GROUP BY balance.lot_id
       )
       SELECT lot.id AS "lotId", lot.quantity, lot.units_left AS "unitsLeft", lot.unit_cost_vnd AS "unitCostVnd",
              lot.received_at AS "receivedAt", coalesce(sales.items, '[]') AS orders,
              coalesce((SELECT sum(quantity) FROM balances WHERE lot_id = lot.id
                         AND owner IN ('reservation', 'checkout_session') AND quantity > 0), 0)::int AS "reservedUnits"
         FROM selected_lots lot LEFT JOIN orders_by_lot sales ON sales.lot_id = lot.id
        ORDER BY lot.received_at DESC, lot.id DESC`,
      { replacements: { productId }, type: QueryTypes.SELECT },
    );
  }

  async add(productId: number, { quantity, ...lot }: ILotUnits, transaction: ITransaction): Promise<void> {
    await StockLotModel.create(
      { ...lot, productId, quantity, unitsLeft: quantity },
      { transaction: toSequelizeTransaction(transaction) },
    );
  }

  async listLeft(productId: number, transaction: ITransaction): Promise<IUnitsOfLot[]> {
    const rows = await StockLotModel.findAll({
      where: { productId, unitsLeft: { [Op.gt]: 0 } },
      order: [
        ['receivedAt', 'ASC'],
        ['id', 'ASC'],
      ],
      transaction: toSequelizeTransaction(transaction),
    });
    return rows.map(({ id, unitsLeft, unitCostVnd, receivedAt }) => ({
      lotId: id as number,
      quantity: unitsLeft,
      unitCostVnd,
      receivedAt,
    }));
  }

  listOwned(owner: IStockCause, productId: number | null, transaction: ITransaction): Promise<IUnitsOfLot[]> {
    return this.sequelize.query<IUnitsOfLot>(
      `SELECT lot.id AS "lotId", sum(used.quantity)::integer AS quantity, lot.unit_cost_vnd AS "unitCostVnd",
              lot.received_at AS "receivedAt"
         FROM inventory.stock_lot_use used JOIN inventory.stock_lot lot ON lot.id = used.lot_id
        WHERE used.owner = :type AND used.owner_id = :id AND (:productId::integer IS NULL OR lot.product_id = :productId)
        GROUP BY lot.id HAVING sum(used.quantity) > 0
        ORDER BY lot.received_at DESC, lot.id DESC`,
      {
        replacements: { ...owner, productId },
        type: QueryTypes.SELECT,
        transaction: toSequelizeTransaction(transaction),
      },
    );
  }

  take(units: readonly IUnitsOfLot[], use: ILotUse, transaction: ITransaction): Promise<void> {
    return this.move(units, 1, use, transaction);
  }

  giveBack(units: readonly IUnitsOfLot[], use: ILotUse, transaction: ITransaction): Promise<void> {
    return this.move(units, -1, use, transaction);
  }

  async passOn(
    units: readonly IUnitsOfLot[],
    from: IStockCause,
    to: IStockCause,
    transaction: ITransaction,
  ): Promise<void> {
    await this.record(units, -1, { cause: from, owner: from }, transaction);
    await this.record(units, 1, { cause: to, owner: to }, transaction);
  }

  async costsOfOrders(orderIds: readonly number[], transaction?: ITransaction): Promise<ICostOfGoods[]> {
    if (!orderIds.length) return [];
    return this.sequelize.query<ICostOfGoods>(
      `SELECT used.cause_id AS "orderId", lot.product_id AS "productId", sum(used.quantity)::integer AS quantity,
              CASE WHEN bool_and(lot.unit_cost_vnd IS NOT NULL)
                   THEN sum(used.quantity * lot.unit_cost_vnd::bigint)::float8 END AS "costVnd"
         FROM inventory.stock_lot_use used JOIN inventory.stock_lot lot ON lot.id = used.lot_id
        WHERE used.cause = 'order' AND used.cause_id IN (:orderIds)
        GROUP BY used.cause_id, lot.product_id HAVING sum(used.quantity) > 0`,
      {
        replacements: { orderIds },
        type: QueryTypes.SELECT,
        ...(transaction && { transaction: toSequelizeTransaction(transaction) }),
      },
    );
  }

  /** `out` is 1 for units that leave their lot and -1 for units that come back. */
  private async move(
    units: readonly IUnitsOfLot[],
    out: 1 | -1,
    use: ILotUse,
    transaction: ITransaction,
  ): Promise<void> {
    for (const { lotId, quantity } of units)
      await StockLotModel.increment(
        { unitsLeft: -out * quantity },
        { where: { id: lotId }, transaction: toSequelizeTransaction(transaction) },
      );
    await this.record(units, out, use, transaction);
  }

  private async record(
    units: readonly IUnitsOfLot[],
    out: 1 | -1,
    { cause, owner }: ILotUse,
    transaction: ITransaction,
  ): Promise<void> {
    await StockLotUseModel.bulkCreate(
      units.map(({ lotId, quantity }) => ({
        lotId,
        quantity: out * quantity,
        cause: cause.type,
        causeId: cause.id,
        owner: owner.type,
        ownerId: owner.id,
      })),
      { transaction: toSequelizeTransaction(transaction) },
    );
  }
}
