import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PRICE_REPOSITORY } from './application/ports/price.repository.interface.js';
import { ProductCostProfileModel } from './infrastructure/persistence/product-cost-profile.model.js';
import { ProductDiscountModel } from './infrastructure/persistence/product-discount.model.js';
import { SequelizePriceRepository } from './infrastructure/persistence/sequelize-price.repository.js';
import { PricingFacade } from './pricing.facade.js';

@Module({
  imports: [SequelizeModule.forFeature([ProductDiscountModel, ProductCostProfileModel])],
  providers: [{ provide: PRICE_REPOSITORY, useClass: SequelizePriceRepository }, PricingFacade],
  exports: [PricingFacade],
})
export class PricingModule {}
