import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { ProductsModule } from '../products/index.js';
import { ApproveCostsHandler } from './application/commands/approve-costs/approve-costs.handler.js';
import { ApproveSellingPriceHandler } from './application/commands/approve-selling-price/approve-selling-price.handler.js';
import { ProposeCostsHandler } from './application/commands/propose-costs/propose-costs.handler.js';
import { WithdrawCostsHandler } from './application/commands/withdraw-costs/withdraw-costs.handler.js';
import { COST_PROFILE_REPOSITORY } from './application/ports/cost-profile.repository.interface.js';
import { PRICE_REPOSITORY } from './application/ports/price.repository.interface.js';
import { ListProductPricesHandler } from './application/queries/list-product-prices/list-product-prices.handler.js';
import { ProductCostProfileModel } from './infrastructure/persistence/product-cost-profile.model.js';
import { ProductDiscountModel } from './infrastructure/persistence/product-discount.model.js';
import { CostProfileRepository } from './infrastructure/persistence/cost-profile.repository.js';
import { PriceRepository } from './infrastructure/persistence/price.repository.js';
import { PricingController } from './presentation/admin/pricing.controller.js';
import { PricingFacade } from './pricing.facade.js';

@Module({
  imports: [CqrsModule, ProductsModule, SequelizeModule.forFeature([ProductDiscountModel, ProductCostProfileModel])],
  controllers: [PricingController],
  providers: [
    { provide: COST_PROFILE_REPOSITORY, useClass: CostProfileRepository },
    ApproveSellingPriceHandler,
    ProposeCostsHandler,
    ApproveCostsHandler,
    WithdrawCostsHandler,
    ListProductPricesHandler,
    { provide: PRICE_REPOSITORY, useClass: PriceRepository },
    PricingFacade,
  ],
  exports: [PricingFacade],
})
export class PricingModule {}
