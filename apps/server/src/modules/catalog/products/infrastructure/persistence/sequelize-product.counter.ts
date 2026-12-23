import { Injectable, type OnModuleInit } from '@nestjs/common';
import { col, fn, type WhereOptions } from 'sequelize';
import { CategoriesService, type IProductCounter } from '../../../categories/index.js';
import { ProductModel } from './product.model.js';

/** `isSellable` as a condition of a query. */
const IS_VISIBLE: WhereOptions = {
  catalogCanonicalId: null,
  isArchived: false,
  inventoryStatus: 'available',
  listingStatus: 'published',
};

/** Counts products for the lists of `categories`. */
@Injectable()
export class SequelizeProductCounter implements IProductCounter, OnModuleInit {
  constructor(private readonly categories: CategoriesService) {}

  onModuleInit(): void {
    this.categories.countProductsWith(this);
  }

  async countByCategory({ isOnlyVisible }: { readonly isOnlyVisible: boolean }): Promise<ReadonlyMap<number, number>> {
    const rows = await ProductModel.findAll({
      attributes: ['categoryId', [fn('count', col('id')), 'products']],
      where: isOnlyVisible ? IS_VISIBLE : {},
      group: ['categoryId'],
    });
    return new Map(
      rows.flatMap((row) => (row.categoryId === null ? [] : [[row.categoryId, Number(row.get('products'))] as const])),
    );
  }
}
