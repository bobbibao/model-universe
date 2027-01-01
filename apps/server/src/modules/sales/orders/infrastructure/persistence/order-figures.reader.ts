import { Injectable } from '@nestjs/common';
import { type IncludeOptions, Op, QueryTypes, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type {
  IOrderFigures,
  IOrderFiguresFilter,
  IOrderFiguresReader,
} from '../../application/ports/order-figures.reader.interface.js';
import { OrderItemModel } from './order-item.model.js';
import { OrderModel } from './order.model.js';

/** All that leaves the database. */
const FIGURES = ['id', 'status', 'paymentStatus', 'totalVnd', 'createdAt', 'deliveredAt'];
const LINES: IncludeOptions = {
  model: OrderItemModel,
  attributes: ['id', 'productId', 'productName', 'quantity', 'unitPriceVnd'],
};

const toFigures = (row: OrderModel): IOrderFigures => ({
  id: row.id as number,
  status: row.status,
  paymentStatus: row.paymentStatus,
  totalVnd: row.totalVnd,
  createdAt: row.createdAt as Date,
  deliveredAt: row.deliveredAt,
  lines: row.items
    .toSorted((one, other) => one.id - other.id)
    .map(({ productId, productName, quantity, unitPriceVnd }) => ({ productId, productName, quantity, unitPriceVnd })),
});

@Injectable()
export class OrderFiguresReader implements IOrderFiguresReader {
  constructor(private readonly sequelize: Sequelize) {}

  async list(
    { statuses, productId, placedAfter }: IOrderFiguresFilter,
    { page, perPage }: IPageRequest,
  ): Promise<IPage<IOrderFigures>> {
    const where: WhereOptions = {
      ...(statuses?.length && { status: [...statuses] }),
      ...(placedAfter && { createdAt: { [Op.gte]: placedAfter } }),
      ...(productId !== undefined && { id: await this.idsWith(productId) }),
    };
    const { rows, count } = await OrderModel.findAndCountAll({
      attributes: FIGURES,
      where,
      include: [LINES],
      distinct: true,
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toFigures), page, perPage, total: count };
  }

  async find(orderId: number): Promise<IOrderFigures | null> {
    const row = await OrderModel.findByPk(orderId, { attributes: FIGURES, include: [LINES] });
    return row && toFigures(row);
  }

  async unitsToShip(productIds: readonly number[]): Promise<ReadonlyMap<number, number>> {
    if (productIds.length === 0) return new Map();
    const rows = await this.sequelize.query<{ productId: number; units: number }>(
      `SELECT line.product_id AS "productId", sum(line.quantity)::integer AS units
         FROM orders.order_item line JOIN orders."order" placed ON placed.id = line.order_id
        WHERE line.product_id IN (:productIds) AND placed.status = 'PROCESSING'
        GROUP BY line.product_id`,
      { replacements: { productIds }, type: QueryTypes.SELECT },
    );
    return new Map(rows.map(({ productId, units }) => [productId, units]));
  }

  private async idsWith(productId: number): Promise<number[]> {
    const lines = await OrderItemModel.findAll({ attributes: ['orderId'], where: { productId } });
    return [...new Set(lines.map(({ orderId }) => orderId))];
  }
}
