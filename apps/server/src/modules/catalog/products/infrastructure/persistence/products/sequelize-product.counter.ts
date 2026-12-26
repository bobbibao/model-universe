import { Injectable, type OnModuleInit } from '@nestjs/common';
import { col, fn, type WhereOptions } from 'sequelize';
import { CategoriesService, type IProductCounter } from '../../../../categories/index.js';
import { ProductModel } from './product.model.js';

/** What today's shop counts for customers: drafts and merged duplicates too, unlike `isSellable`. */
const COUNTED_FOR_CUSTOMERS: WhereOptions = { isArchived: false, inventoryStatus: 'available' };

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
      where: isOnlyVisible ? COUNTED_FOR_CUSTOMERS : {},
      group: ['categoryId'],
    });
    return new Map(
      rows.flatMap((row) => (row.categoryId === null ? [] : [[row.categoryId, Number(row.get('products'))] as const])),
    );
  }
}
