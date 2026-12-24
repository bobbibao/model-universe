import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ProductsModule } from '../../catalog/products/index.js';
import { AdminCompetitorCampaignsController } from './admin-competitor-campaigns.controller.js';
import { AdminCompetitorPricesController } from './admin-competitor-prices.controller.js';
import { AdminCompetitorsController } from './admin-competitors.controller.js';
import { AdminMarketController } from './admin-market.controller.js';
import { CompetitorCampaignModel } from './competitor-campaign.model.js';
import { CompetitorCampaignsService } from './competitor-campaigns.service.js';
import { CompetitorPriceModel } from './competitor-price.model.js';
import { CompetitorPricesService } from './competitor-prices.service.js';
import { CompetitorModel } from './competitor.model.js';
import { CompetitorsService } from './competitors.service.js';
import { MarketEventModel } from './market-event.model.js';
import { MarketFacade } from './market.facade.js';
import { MarketService } from './market.service.js';
import { MarketSourceModel } from './market-source.model.js';
import { PRODUCT_LOOKUP } from './product-lookup.interface.js';
import { SequelizeProductLookup } from './sequelize-product.lookup.js';
import { TrendPointModel } from './trend-point.model.js';

@Module({
  imports: [
    ProductsModule,
    SequelizeModule.forFeature([
      CompetitorModel,
      CompetitorPriceModel,
      CompetitorCampaignModel,
      MarketEventModel,
      MarketSourceModel,
      TrendPointModel,
    ]),
  ],
  controllers: [
    AdminCompetitorsController,
    AdminCompetitorPricesController,
    AdminCompetitorCampaignsController,
    AdminMarketController,
  ],
  providers: [
    { provide: PRODUCT_LOOKUP, useClass: SequelizeProductLookup },
    CompetitorsService,
    CompetitorPricesService,
    CompetitorCampaignsService,
    MarketService,
    MarketFacade,
  ],
  exports: [MarketFacade],
})
export class MarketModule {}
