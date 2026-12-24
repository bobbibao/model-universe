import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AdminConditionTreeController } from './admin-condition-tree.controller.js';
import { AdminConditionTypesController } from './admin-condition-types.controller.js';
import { CatalogLock } from './catalog.lock.js';
import { ConditionNodeModel } from './condition-node.model.js';
import { ConditionTreeService } from './condition-tree.service.js';
import { ConditionTypeModel } from './condition-type.model.js';
import { ConditionTypesService } from './condition-types.service.js';
import { ConditionUsageModel } from './condition-usage.model.js';
import { ConditionsController } from './conditions.controller.js';
import { ConditionsFacade } from './conditions.facade.js';
import { ModelFamiliesService } from './model-families.service.js';
import { ModelFamilyModel } from './model-family.model.js';
import { ProductConditionsRegistry } from './product-conditions.registry.js';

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
