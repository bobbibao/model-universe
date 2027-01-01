import { Injectable } from '@nestjs/common';
import { literal, Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  INewStockImport,
  IStockImportRepository,
} from '../../../application/ports/stock-import.repository.interface.js';
import type { IStockImport } from '../../../domain/stock-import.js';
import { StockImportItemModel } from './stock-import-item.model.js';
import { StockImportModel } from './stock-import.model.js';

const toStockImport = (row: StockImportModel): IStockImport => ({
  id: row.id as number,
  supplierId: row.supplierId,
  source: row.source,
  createdByUserId: row.createdByUserId,
  note: row.note,
  totalCostVnd: Number(row.totalCostVnd),
  createdAt: row.createdAt as Date,
  items: (row.items ?? []).map(({ productId, quantity, importPriceVnd, location }) => ({
    ...{ productId, quantity, importPriceVnd, location },
  })),
});

/** Its lines in the order of the products. */
const ITEMS = { model: StockImportItemModel, separate: true, order: [['productId', 'ASC']] as [string, string][] };

@Injectable()
export class StockImportRepository implements IStockImportRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async add(stockImport: INewStockImport, transaction: ITransaction): Promise<IStockImport> {
    const row = await StockImportModel.create(
      { ...stockImport },
      { include: [StockImportItemModel], transaction: toSequelizeTransaction(transaction) },
    );
    return toStockImport(row);
  }

  async find(id: number): Promise<IStockImport | null> {
    const row = await StockImportModel.findByPk(id, { include: [ITEMS] });
    return row && toStockImport(row);
  }

  async findByRequest(
    createdByUserId: number,
    requestKey: string,
    transaction: ITransaction,
  ): Promise<IStockImport | null> {
    const row = await StockImportModel.findOne({
      where: { createdByUserId, requestKey },
      include: [ITEMS],
      transaction: toSequelizeTransaction(transaction),
    });
    return row && toStockImport(row);
  }

  async list({ page, perPage }: IPageRequest, supplierId?: number, productId?: number): Promise<IPage<IStockImport>> {
    const where = {
      ...(supplierId === undefined ? {} : { supplierId }),
      ...(productId === undefined
        ? {}
        : {
            id: {
              [Op.in]: literal(
                `(SELECT stock_import_id FROM inventory.stock_import_item WHERE product_id = ${this.sequelize.escape(productId)})`,
              ),
            },
          }),
    };
    const [rows, total] = await Promise.all([
      StockImportModel.findAll({
        where,
        include: [ITEMS],
        order: [
          ['createdAt', 'DESC'],
          ['id', 'DESC'],
        ],
        limit: perPage,
        offset: (page - 1) * perPage,
      }),
      StockImportModel.count({ where }),
    ]);
    return { items: rows.map(toStockImport), page, perPage, total };
  }

  async lastReceivedAt(transaction: ITransaction): Promise<ReadonlyMap<number, Date>> {
    const rows = await StockImportModel.findAll({
      attributes: ['createdAt'],
      include: [{ model: StockImportItemModel, attributes: ['productId'] }],
      order: [['createdAt', 'ASC']],
      transaction: toSequelizeTransaction(transaction),
    });
    // The latest comes last and stays.
    return new Map(
      rows.flatMap(({ createdAt, items }) => (items ?? []).map((line) => [line.productId, createdAt as Date])),
    );
  }

  async hasAnyOfSupplier(supplierId: number, transaction: ITransaction): Promise<boolean> {
    const count = await StockImportModel.count({
      where: { supplierId },
      transaction: toSequelizeTransaction(transaction),
    });
    return count > 0;
  }
}
