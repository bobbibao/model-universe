import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CategoriesModule } from '../categories/index.js';
import { MediaModule } from '../media/index.js';
import { PRODUCT_PRICES_REPOSITORY } from './application/ports/product-prices.repository.interface.js';
import { RECEIVABLE_PRODUCT_REPOSITORY } from './application/ports/receivable-product.repository.interface.js';
import { SALE_ITEM_REPOSITORY } from './application/ports/sale-item.repository.interface.js';
import { ConditionNodeModel } from './infrastructure/persistence/condition-node.model.js';
import { ProductModel } from './infrastructure/persistence/product.model.js';
import { SequelizeProductCounter } from './infrastructure/persistence/sequelize-product.counter.js';
import { SequelizeProductPricesRepository } from './infrastructure/persistence/sequelize-product-prices.repository.js';
import { SequelizeReceivableProductRepository } from './infrastructure/persistence/sequelize-receivable-product.repository.js';
import { SequelizeSaleItemRepository } from './infrastructure/persistence/sequelize-sale-item.repository.js';
import { ProductsFacade } from './products.facade.js';

@Module({
  imports: [CategoriesModule, MediaModule, SequelizeModule.forFeature([ProductModel, ConditionNodeModel])],
  providers: [
    { provide: SALE_ITEM_REPOSITORY, useClass: SequelizeSaleItemRepository },
    { provide: RECEIVABLE_PRODUCT_REPOSITORY, useClass: SequelizeReceivableProductRepository },
    { provide: PRODUCT_PRICES_REPOSITORY, useClass: SequelizeProductPricesRepository },
    SequelizeProductCounter,
    ProductsFacade,
  ],
  exports: [ProductsFacade],
})
export class ProductsModule {}
