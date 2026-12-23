import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { SALE_ITEM_REPOSITORY } from './application/ports/sale-item.repository.interface.js';
import { ConditionNodeModel } from './infrastructure/persistence/condition-node.model.js';
import { ProductModel } from './infrastructure/persistence/product.model.js';
import { SequelizeSaleItemRepository } from './infrastructure/persistence/sequelize-sale-item.repository.js';
import { ProductsFacade } from './products.facade.js';

@Module({
  imports: [SequelizeModule.forFeature([ProductModel, ConditionNodeModel])],
  providers: [{ provide: SALE_ITEM_REPOSITORY, useClass: SequelizeSaleItemRepository }, ProductsFacade],
  exports: [ProductsFacade],
})
export class ProductsModule {}
