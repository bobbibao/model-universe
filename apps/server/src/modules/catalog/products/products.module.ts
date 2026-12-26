import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { CategoriesModule } from '../categories/index.js';
import { ConditionsModule } from '../conditions/index.js';
import { MediaModule } from '../media/index.js';
import { AddProductConditionHandler } from './application/products/commands/add-product-condition/add-product-condition.handler.js';
import { AddProductHandler } from './application/products/commands/add-product/add-product.handler.js';
import { ArchiveProductHandler } from './application/products/commands/archive-product/archive-product.handler.js';
import { EditProductHandler } from './application/products/commands/edit-product/edit-product.handler.js';
import { EditProductsInBulkHandler } from './application/products/commands/edit-products-in-bulk/edit-products-in-bulk.handler.js';
import { UploadProductPicturesHandler } from './application/products/commands/upload-product-pictures/upload-product-pictures.handler.js';
import { VerifyOwnershipHandler } from './application/products/commands/verify-ownership/verify-ownership.handler.js';
import { GetProductHandler } from './application/products/queries/get-product/get-product.handler.js';
import { ListProductsHandler } from './application/search/queries/list-products/list-products.handler.js';
import { GetProductFiltersHandler } from './application/search/queries/get-product-filters/get-product-filters.handler.js';
import { GetProductPageHandler } from './application/search/queries/get-product-page/get-product-page.handler.js';
import { ListRelatedProductsHandler } from './application/search/queries/list-related-products/list-related-products.handler.js';
import { ListModelCombinationsHandler } from './application/shelf/queries/list-model-combinations/list-model-combinations.handler.js';
import { ListShelfHandler } from './application/shelf/queries/list-shelf/list-shelf.handler.js';
import { ListShelfByModelHandler } from './application/shelf/queries/list-shelf-by-model/list-shelf-by-model.handler.js';
import { GetShelfStatsHandler } from './application/shelf/queries/get-shelf-stats/get-shelf-stats.handler.js';
import { PRODUCT_CATALOG } from './application/search/ports/product.catalog.interface.js';
import { PRODUCT_SHELF } from './application/shelf/ports/product.shelf.interface.js';
import { ProductCards } from './application/search/services/product-cards.js';
import { SalePricesRegistry } from './application/prices/services/sale-prices.registry.js';
import { SequelizeProductCatalog } from './infrastructure/persistence/search/sequelize-product.catalog.js';
import { SequelizeProductShelf } from './infrastructure/persistence/shelf/sequelize-product.shelf.js';
import { ProductShelfController } from './presentation/admin/product-shelf.controller.js';
import { ProductController } from './presentation/customer/product.controller.js';
import { PROMOTED_PRODUCT_READER } from './application/sale-items/ports/promoted-product.reader.interface.js';
import { PRODUCT_READER } from './application/products/ports/product.reader.interface.js';
import { PRODUCT_RECORDS } from './application/products/ports/product-records.interface.js';
import { PRODUCT_REPOSITORY } from './application/products/ports/product.repository.interface.js';
import { ProductAdder } from './application/products/services/product.adder.js';
import { ProductPlacer } from './application/products/services/product.placer.js';
import { ProductImageModel } from './infrastructure/persistence/products/product-image.model.js';
import { ProductSourceModel } from './infrastructure/persistence/products/product-source.model.js';
import { SequelizePromotedProductReader } from './infrastructure/persistence/sale-items/sequelize-promoted-product.reader.js';
import { SequelizeProductReader } from './infrastructure/persistence/products/sequelize-product.reader.js';
import { SequelizeProductRecords } from './infrastructure/persistence/products/sequelize-product.records.js';
import { SequelizeProductRepository } from './infrastructure/persistence/products/sequelize-product.repository.js';
import { AdminProductController } from './presentation/admin/admin-product.controller.js';
import { PRODUCT_PLACEMENT_REPOSITORY } from './application/sale-items/ports/product-placement.repository.interface.js';
import { PRODUCT_PRICES_REPOSITORY } from './application/prices/ports/product-prices.repository.interface.js';
import { LISTING_REPOSITORY } from './application/listings/ports/listing.repository.interface.js';
import { RECEIVABLE_PRODUCT_REPOSITORY } from './application/sale-items/ports/receivable-product.repository.interface.js';
import { SALE_ITEM_REPOSITORY } from './application/sale-items/ports/sale-item.repository.interface.js';
import { ProductModel } from './infrastructure/persistence/products/product.model.js';
import { SequelizeProductConditions } from './infrastructure/persistence/products/sequelize-product.conditions.js';
import { SequelizeProductCounter } from './infrastructure/persistence/products/sequelize-product.counter.js';
import { SequelizeProductPlacementRepository } from './infrastructure/persistence/sale-items/sequelize-product-placement.repository.js';
import { SequelizeProductPricesRepository } from './infrastructure/persistence/prices/sequelize-product-prices.repository.js';
import { SequelizeListingRepository } from './infrastructure/persistence/listings/sequelize-listing.repository.js';
import { SequelizeReceivableProductRepository } from './infrastructure/persistence/sale-items/sequelize-receivable-product.repository.js';
import { SequelizeSaleItemRepository } from './infrastructure/persistence/sale-items/sequelize-sale-item.repository.js';
import { ProductsFacade } from './products.facade.js';
import { TRADE_PRODUCT_READER } from './application/trade/ports/trade-product.reader.interface.js';
import { SequelizeTradeProductReader } from './infrastructure/persistence/trade/sequelize-trade-product.reader.js';
import { SequelizeSellerListings } from './infrastructure/persistence/listings/sequelize-seller-listings.js';
import { SellerListingsFacade } from './seller-listings.facade.js';
import { TradeProductsFacade } from './trade-products.facade.js';

@Module({
  imports: [
    CategoriesModule,
    ConditionsModule,
    CqrsModule,
    MediaModule,
    SequelizeModule.forFeature([ProductImageModel, ProductModel, ProductSourceModel]),
  ],
  // The shelf comes first: `/stats` is no product id.
  controllers: [ProductShelfController, AdminProductController, ProductController],
  providers: [
    { provide: PRODUCT_CATALOG, useClass: SequelizeProductCatalog },
    { provide: PRODUCT_SHELF, useClass: SequelizeProductShelf },
    { provide: PRODUCT_REPOSITORY, useClass: SequelizeProductRepository },
    { provide: PRODUCT_READER, useClass: SequelizeProductReader },
    { provide: PROMOTED_PRODUCT_READER, useClass: SequelizePromotedProductReader },
    { provide: PRODUCT_RECORDS, useClass: SequelizeProductRecords },
    { provide: SALE_ITEM_REPOSITORY, useClass: SequelizeSaleItemRepository },
    { provide: LISTING_REPOSITORY, useClass: SequelizeListingRepository },
    { provide: RECEIVABLE_PRODUCT_REPOSITORY, useClass: SequelizeReceivableProductRepository },
    { provide: PRODUCT_PRICES_REPOSITORY, useClass: SequelizeProductPricesRepository },
    { provide: PRODUCT_PLACEMENT_REPOSITORY, useClass: SequelizeProductPlacementRepository },
    { provide: TRADE_PRODUCT_READER, useClass: SequelizeTradeProductReader },
    { provide: SellerListingsFacade, useClass: SequelizeSellerListings },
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
    ProductCards,
    SalePricesRegistry,
    ListProductsHandler,
    GetProductFiltersHandler,
    GetProductPageHandler,
    ListRelatedProductsHandler,
    ListModelCombinationsHandler,
    ListShelfHandler,
    ListShelfByModelHandler,
    GetShelfStatsHandler,
    ProductsFacade,
    TradeProductsFacade,
  ],
  exports: [ProductsFacade, SellerListingsFacade, TradeProductsFacade],
})
export class ProductsModule {}
