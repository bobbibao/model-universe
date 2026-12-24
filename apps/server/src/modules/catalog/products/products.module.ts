import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CategoriesModule } from '../categories/index.js';
import { ConditionsModule } from '../conditions/index.js';
import { MediaModule } from '../media/index.js';
import { PRODUCT_PRICES_REPOSITORY } from './application/ports/product-prices.repository.interface.js';
import { RECEIVABLE_PRODUCT_REPOSITORY } from './application/ports/receivable-product.repository.interface.js';
import { SALE_ITEM_REPOSITORY } from './application/ports/sale-item.repository.interface.js';
import { ProductModel } from './infrastructure/persistence/product.model.js';
import { SequelizeProductConditions } from './infrastructure/persistence/sequelize-product.conditions.js';
import { SequelizeProductCounter } from './infrastructure/persistence/sequelize-product.counter.js';
import { SequelizeProductPricesRepository } from './infrastructure/persistence/sequelize-product-prices.repository.js';
import { SequelizeReceivableProductRepository } from './infrastructure/persistence/sequelize-receivable-product.repository.js';
import { SequelizeSaleItemRepository } from './infrastructure/persistence/sequelize-sale-item.repository.js';
import { ProductsFacade } from './products.facade.js';

@Module({
  imports: [CategoriesModule, ConditionsModule, MediaModule, SequelizeModule.forFeature([ProductModel])],
  providers: [
    { provide: SALE_ITEM_REPOSITORY, useClass: SequelizeSaleItemRepository },
    { provide: RECEIVABLE_PRODUCT_REPOSITORY, useClass: SequelizeReceivableProductRepository },
    { provide: PRODUCT_PRICES_REPOSITORY, useClass: SequelizeProductPricesRepository },
    SequelizeProductCounter,
    SequelizeProductConditions,
    ProductsFacade,
  ],
  exports: [ProductsFacade],
})
export class ProductsModule {}
