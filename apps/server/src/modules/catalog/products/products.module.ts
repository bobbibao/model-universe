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
import { ListModelCombinationsHandler } from './application/search/queries/list-model-combinations/list-model-combinations.handler.js';
import { ListShelfHandler } from './application/search/queries/list-shelf/list-shelf.handler.js';
import { ListShelfByModelHandler } from './application/search/queries/list-shelf-by-model/list-shelf-by-model.handler.js';
import { GetShelfStatsHandler } from './application/search/queries/get-shelf-stats/get-shelf-stats.handler.js';
import { PRODUCT_CATALOG } from './application/search/product.catalog.interface.js';
import { PRODUCT_SHELF } from './application/search/product.shelf.interface.js';
import { ProductCards } from './application/search/product-cards.js';
import { SalePricesRegistry } from './application/sale-items/sale-prices.registry.js';
import { ProductCatalog } from './infrastructure/persistence/search/product.catalog.js';
import { ProductShelf } from './infrastructure/persistence/search/product.shelf.js';
import { ProductShelfController } from './presentation/admin/product-shelf.controller.js';
import { ProductController } from './presentation/customer/product.controller.js';
import { PROMOTED_PRODUCT_READER } from './application/sale-items/promoted-product.reader.interface.js';
import { PRODUCT_READER } from './application/products/product.reader.interface.js';
import { PRODUCT_RECORDS } from './application/products/product-records.interface.js';
import { PRODUCT_REPOSITORY } from './application/products/product.repository.interface.js';
import { ProductAdder } from './application/products/product.adder.js';
import { ProductEditor } from './application/products/product.editor.js';
import { ProductPlacer } from './application/products/product.placer.js';
import { ProductImageModel } from './infrastructure/persistence/products/product-image.model.js';
import { ProductSourceModel } from './infrastructure/persistence/products/product-source.model.js';
import { PromotedProductReader } from './infrastructure/persistence/sale-items/promoted-product.reader.js';
import { ProductReader } from './infrastructure/persistence/products/product.reader.js';
import { ProductRecords } from './infrastructure/persistence/products/product.records.js';
import { ProductRepository } from './infrastructure/persistence/products/product.repository.js';
import { AdminProductController } from './presentation/admin/admin-product.controller.js';
import { PRODUCT_PLACEMENT_REPOSITORY } from './application/sale-items/product-placement.repository.interface.js';
import { PRODUCT_PRICES_REPOSITORY } from './application/sale-items/product-prices.repository.interface.js';
import { LISTING_REPOSITORY } from './application/products/listing.repository.interface.js';
import { RECEIVABLE_PRODUCT_REPOSITORY } from './application/sale-items/receivable-product.repository.interface.js';
import { SALE_ITEM_REPOSITORY } from './application/sale-items/sale-item.repository.interface.js';
import { ProductModel } from './infrastructure/persistence/products/product.model.js';
import { ProductConditions } from './infrastructure/persistence/products/product.conditions.js';
import { ProductCounter } from './infrastructure/persistence/products/product.counter.js';
import { ProductPlacementRepository } from './infrastructure/persistence/sale-items/product-placement.repository.js';
import { ProductPricesRepository } from './infrastructure/persistence/sale-items/product-prices.repository.js';
import { ListingRepository } from './infrastructure/persistence/products/listing.repository.js';
import { ReceivableProductRepository } from './infrastructure/persistence/sale-items/receivable-product.repository.js';
import { SaleItemRepository } from './infrastructure/persistence/sale-items/sale-item.repository.js';
import { ProductChangesFacade } from './product-changes.facade.js';
import { ProductsFacade } from './products.facade.js';
import { TRADE_PRODUCT_READER } from './application/sale-items/trade-product.reader.interface.js';
import { TradeProductReader } from './infrastructure/persistence/sale-items/trade-product.reader.js';
import { PartProducts } from './infrastructure/persistence/sale-items/part-products.js';
import { PartProductsFacade } from './part-products.facade.js';
import { SellerListings } from './infrastructure/persistence/products/seller-listings.js';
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
    { provide: PRODUCT_CATALOG, useClass: ProductCatalog },
    { provide: PRODUCT_SHELF, useClass: ProductShelf },
    { provide: PRODUCT_REPOSITORY, useClass: ProductRepository },
    { provide: PRODUCT_READER, useClass: ProductReader },
    { provide: PROMOTED_PRODUCT_READER, useClass: PromotedProductReader },
    { provide: PRODUCT_RECORDS, useClass: ProductRecords },
    { provide: SALE_ITEM_REPOSITORY, useClass: SaleItemRepository },
    { provide: LISTING_REPOSITORY, useClass: ListingRepository },
    { provide: RECEIVABLE_PRODUCT_REPOSITORY, useClass: ReceivableProductRepository },
    { provide: PRODUCT_PRICES_REPOSITORY, useClass: ProductPricesRepository },
    { provide: PRODUCT_PLACEMENT_REPOSITORY, useClass: ProductPlacementRepository },
    { provide: TRADE_PRODUCT_READER, useClass: TradeProductReader },
    { provide: PartProductsFacade, useClass: PartProducts },
    { provide: SellerListingsFacade, useClass: SellerListings },
    ProductCounter,
    ProductConditions,
    ProductAdder,
    ProductEditor,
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
    ProductChangesFacade,
    ProductsFacade,
    TradeProductsFacade,
  ],
  exports: [PartProductsFacade, ProductChangesFacade, ProductsFacade, SellerListingsFacade, TradeProductsFacade],
})
export class ProductsModule {}
