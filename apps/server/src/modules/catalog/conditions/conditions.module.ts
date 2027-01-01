import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AdminConditionTreeController } from './controllers/admin-condition-tree.controller.js';
import { AdminConditionTypesController } from './controllers/admin-condition-types.controller.js';
import { CatalogLock } from './services/catalog.lock.js';
import { ConditionNodeModel } from './models/condition-node.model.js';
import { ConditionTreeService } from './services/condition-tree.service.js';
import { ConditionTypeModel } from './models/condition-type.model.js';
import { ConditionTypesService } from './services/condition-types.service.js';
import { ConditionUsageModel } from './models/condition-usage.model.js';
import { ConditionsController } from './controllers/conditions.controller.js';
import { ConditionsFacade } from './conditions.facade.js';
import { ModelFamiliesService } from './services/model-families.service.js';
import { ModelFamilyModel } from './models/model-family.model.js';
import { ProductConditionsRegistry } from './services/product-conditions.registry.js';

@Module({
  imports: [
    SequelizeModule.forFeature([ConditionNodeModel, ConditionUsageModel, ConditionTypeModel, ModelFamilyModel]),
  ],
  controllers: [ConditionsController, AdminConditionTypesController, AdminConditionTreeController],
  providers: [
    CatalogLock,
    ProductConditionsRegistry,
    ConditionTreeService,
    ConditionTypesService,
    ModelFamiliesService,
    ConditionsFacade,
  ],
  exports: [ConditionsFacade],
})
export class ConditionsModule {}
