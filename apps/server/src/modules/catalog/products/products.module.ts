import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { CategoriesModule } from '../categories/index.js';
import { ConditionsModule } from '../conditions/index.js';
import { MediaModule } from '../media/index.js';
import { AddProductConditionHandler } from './application/commands/add-product-condition/add-product-condition.handler.js';
import { AddProductHandler } from './application/commands/add-product/add-product.handler.js';
import { ArchiveProductHandler } from './application/commands/archive-product/archive-product.handler.js';
import { EditProductHandler } from './application/commands/edit-product/edit-product.handler.js';
import { EditProductsInBulkHandler } from './application/commands/edit-products-in-bulk/edit-products-in-bulk.handler.js';
import { UploadProductPicturesHandler } from './application/commands/upload-product-pictures/upload-product-pictures.handler.js';
import { VerifyOwnershipHandler } from './application/commands/verify-ownership/verify-ownership.handler.js';
import { GetProductHandler } from './application/queries/get-product/get-product.handler.js';
import { PRODUCT_READER } from './application/ports/product.reader.interface.js';
import { PRODUCT_RECORDS } from './application/ports/product-records.interface.js';
import { PRODUCT_REPOSITORY } from './application/ports/product.repository.interface.js';
import { ProductAdder } from './application/services/product.adder.js';
import { ProductPlacer } from './application/services/product.placer.js';
import { ProductImageModel } from './infrastructure/persistence/product-image.model.js';
import { ProductSourceModel } from './infrastructure/persistence/product-source.model.js';
import { SequelizeProductReader } from './infrastructure/persistence/sequelize-product.reader.js';
import { SequelizeProductRecords } from './infrastructure/persistence/sequelize-product.records.js';
import { SequelizeProductRepository } from './infrastructure/persistence/sequelize-product.repository.js';
import { AdminProductController } from './presentation/admin/admin-product.controller.js';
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
  imports: [
    CategoriesModule,
    ConditionsModule,
    CqrsModule,
    MediaModule,
    SequelizeModule.forFeature([ProductImageModel, ProductModel, ProductSourceModel]),
  ],
  controllers: [AdminProductController],
  providers: [
    { provide: PRODUCT_REPOSITORY, useClass: SequelizeProductRepository },
    { provide: PRODUCT_READER, useClass: SequelizeProductReader },
    { provide: PRODUCT_RECORDS, useClass: SequelizeProductRecords },
    { provide: SALE_ITEM_REPOSITORY, useClass: SequelizeSaleItemRepository },
    { provide: RECEIVABLE_PRODUCT_REPOSITORY, useClass: SequelizeReceivableProductRepository },
    { provide: PRODUCT_PRICES_REPOSITORY, useClass: SequelizeProductPricesRepository },
    SequelizeProductCounter,
    SequelizeProductConditions,
    ProductAdder,
    ProductPlacer,
    AddProductConditionHandler,
    AddProductHandler,
    ArchiveProductHandler,
    EditProductHandler,
    EditProductsInBulkHandler,
    UploadProductPicturesHandler,
    VerifyOwnershipHandler,
    GetProductHandler,
    ProductsFacade,
  ],
  exports: [ProductsFacade],
})
export class ProductsModule {}
