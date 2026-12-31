import { Injectable, type OnModuleInit } from '@nestjs/common';
import { col, fn, Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { ConditionsFacade, type IConditionSelection, type IProductConditions } from '../../../../conditions/index.js';
import { ProductModel } from './product.model.js';

const inside = (transaction: ITransaction | undefined) =>
  transaction ? { transaction: toSequelizeTransaction(transaction) } : {};

/** Tells `conditions` which of them products have. */
@Injectable()
export class ProductConditions implements IProductConditions, OnModuleInit {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly conditions: ConditionsFacade,
  ) {}

  onModuleInit(): void {
    this.conditions.readProductsFrom(this);
  }

  listSelections(transaction?: ITransaction): Promise<IConditionSelection[]> {
    return this.sequelize.query<IConditionSelection>(
      `SELECT item_type_key AS "itemType", condition_node_ids AS "nodeIds", count(*)::int AS products
       FROM products.product WHERE condition_node_ids <> '[]'
       GROUP BY item_type_key, condition_node_ids`,
      { type: QueryTypes.SELECT, ...inside(transaction) },
    );
  }

  async countByType(transaction?: ITransaction): Promise<ReadonlyMap<string, number>> {
    const rows = await ProductModel.findAll({
      attributes: ['condition', [fn('count', col('id')), 'products']],
      where: { kind: 'model' },
      group: ['condition'],
      ...inside(transaction),
    });
    return new Map(rows.map((row) => [row.condition, Number(row.get('products'))]));
  }

  async picturesOf(modelFamilyIds: readonly number[]): Promise<ReadonlyMap<number, string>> {
    const rows = await ProductModel.findAll({
      attributes: ['modelFamilyId', 'imageUrl'],
      where: {
        modelFamilyId: { [Op.in]: [...modelFamilyIds] },
        partnerId: null,
        isArchived: false,
        listingStatus: 'published',
        catalogCanonicalId: null,
      },
      order: [['id', 'DESC']],
    });
    // The first product comes last and wins.
    return new Map(
      rows.flatMap(({ modelFamilyId, imageUrl }) => (modelFamilyId === null ? [] : [[modelFamilyId, imageUrl]])),
    );
  }
}
