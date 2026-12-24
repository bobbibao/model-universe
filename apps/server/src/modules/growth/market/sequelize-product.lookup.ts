import { Injectable } from '@nestjs/common';
import { QueryTypes, type Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IProductLookup } from './product-lookup.interface.js';

/** Reads, and never writes, the table of products. */
@Injectable()
export class SequelizeProductLookup implements IProductLookup {
  constructor(private readonly sequelize: Sequelize) {}

  async findIdsBySku(
    skus: readonly string[],
    transaction: Transaction | null = null,
  ): Promise<ReadonlyMap<string, number>> {
    if (!skus.length) return new Map();
    const products = await this.sequelize.query<{ id: number; sku: string }>(
      'SELECT id, sku FROM products.product WHERE sku IN (:skus)',
      { replacements: { skus }, type: QueryTypes.SELECT, transaction },
    );
    return new Map(products.map(({ id, sku }) => [sku, id]));
  }
}
