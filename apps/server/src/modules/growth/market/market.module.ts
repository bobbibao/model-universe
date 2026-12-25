import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ProductsModule } from '../../catalog/products/index.js';
import { AdminCompetitorCampaignsController } from './controllers/admin-competitor-campaigns.controller.js';
import { AdminCompetitorPricesController } from './controllers/admin-competitor-prices.controller.js';
import { AdminCompetitorsController } from './controllers/admin-competitors.controller.js';
import { AdminMarketController } from './controllers/admin-market.controller.js';
import { CompetitorCampaignModel } from './models/competitor-campaign.model.js';
import { CompetitorCampaignsService } from './services/competitor-campaigns.service.js';
import { CompetitorPriceModel } from './models/competitor-price.model.js';
import { CompetitorPricesService } from './services/competitor-prices.service.js';
import { CompetitorModel } from './models/competitor.model.js';
import { CompetitorsService } from './services/competitors.service.js';
import { MarketEventModel } from './models/market-event.model.js';
import { MarketFacade } from './market.facade.js';
import { MarketService } from './services/market.service.js';
import { MarketSourceModel } from './models/market-source.model.js';
import { TrendPointModel } from './models/trend-point.model.js';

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
  providers: [CompetitorsService, CompetitorPricesService, CompetitorCampaignsService, MarketService, MarketFacade],
  exports: [MarketFacade],
})
export class MarketModule {}
