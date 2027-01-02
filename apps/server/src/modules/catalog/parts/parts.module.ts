import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { IdentityModule } from '../../customers/identity/index.js';
import { AuditModule } from '../../operations/audit/index.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { InventoryModule } from '../inventory/index.js';
import { MediaModule } from '../media/index.js';
import { PricingModule } from '../pricing/index.js';
import { ProductsModule } from '../products/index.js';
import { AdminPartCategoriesController } from './controllers/admin-part-categories.controller.js';
import { AdminPartConditionsController } from './controllers/admin-part-conditions.controller.js';
import { AdminPartModelsController } from './controllers/admin-part-models.controller.js';
import { AdminPartStockController } from './controllers/admin-part-stock.controller.js';
import { AdminPartsController } from './controllers/admin-parts.controller.js';
import { PartsController } from './controllers/parts.controller.js';
import { CompatibleModelModel } from './models/compatible-model.model.js';
import { PartCategoryLinkModel } from './models/part-category-link.model.js';
import { PartCategoryModel } from './models/part-category.model.js';
import { PartCompatibilityModel } from './models/part-compatibility.model.js';
import { PartConditionModel } from './models/part-condition.model.js';
import { PartModel } from './models/part.model.js';
import { PartSearchRepository } from './repositories/part-search.repository.js';
import { PartCategoriesService } from './services/part-categories.service.js';
import { PartConditionsService } from './services/part-conditions.service.js';
import { PartEditorService } from './services/part-editor.service.js';
import { PartModelsService } from './services/part-models.service.js';
import { PartSkuService } from './services/part-sku.service.js';
import { PartStockService } from './services/part-stock.service.js';
import { PartRecords } from './services/part.records.js';
import { PartsShopService } from './services/parts-shop.service.js';
import { PartsService } from './services/parts.service.js';
import { ShopModelsService } from './services/shop-models.service.js';

/**
 * Loose parts of models: their own categories, the models they fit, their condition and where they lie. What is sold is a
 * product like any other, so carts, prices, orders, returns and the stock work as they do for models.
 */
@Module({
  imports: [
    AuditModule,
    IdentityModule,
    InventoryModule,
    MediaModule,
    OrdersModule,
    PricingModule,
    ProductsModule,
    SequelizeModule.forFeature([
      ...[CompatibleModelModel, PartCategoryLinkModel, PartCategoryModel, PartCompatibilityModel],
      ...[PartConditionModel, PartModel],
    ]),
  ],
  controllers: [
    ...[AdminPartCategoriesController, AdminPartConditionsController, AdminPartModelsController],
    ...[AdminPartStockController, AdminPartsController, PartsController],
  ],
  providers: [
    ...[PartCategoriesService, PartConditionsService, PartEditorService, PartModelsService, PartRecords],
    ...[PartSearchRepository, PartSkuService, PartStockService, PartsService, PartsShopService, ShopModelsService],
  ],
})
export class PartsModule {}
