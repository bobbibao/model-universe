import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { MediaModule } from '../../catalog/media/index.js';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { LoyaltyModule } from '../../customers/loyalty/index.js';
import { ActivateDraftAdHandler } from './application/commands/activate-draft-ad/activate-draft-ad.handler.js';
import { AddAssetHandler } from './application/commands/add-asset/add-asset.handler.js';
import { ApplyAgentWriteHandler } from './application/commands/apply-agent-write/apply-agent-write.handler.js';
import { EndCampaignHandler } from './application/commands/end-campaign/end-campaign.handler.js';
import { EndDraftHandler } from './application/commands/end-draft/end-draft.handler.js';
import { FollowUpDeliveriesHandler } from './application/commands/follow-up-deliveries/follow-up-deliveries.handler.js';
import { PauseAdsHandler } from './application/commands/pause-ads/pause-ads.handler.js';
import { PublishDraftHandler } from './application/commands/publish-draft/publish-draft.handler.js';
import { RecordOutcomeHandler } from './application/commands/record-outcome/record-outcome.handler.js';
import { SaveDraftHandler } from './application/commands/save-draft/save-draft.handler.js';
import { SyncMetricsHandler } from './application/commands/sync-metrics/sync-metrics.handler.js';
import { UndoAgentWriteHandler } from './application/commands/undo-agent-write/undo-agent-write.handler.js';
import { AD_PLATFORM_ACCOUNTS } from './application/ports/ad-platform.interface.js';
import { AD_REPOSITORY } from './application/ports/ad.repository.interface.js';
import { BUDGET_LEDGER } from './application/ports/budget.ledger.interface.js';
import { CAMPAIGN_REPOSITORY } from './application/ports/campaign.repository.interface.js';
import { DRAFT_REPOSITORY } from './application/ports/draft.repository.interface.js';
import { FACEBOOK_PAGE } from './application/ports/facebook-page.interface.js';
import { GROWTH_SETTINGS_READER } from './application/ports/growth-settings.reader.interface.js';
import { type IMarketingOptions, MARKETING_OPTIONS } from './application/ports/marketing-options.interface.js';
import { MARKETING_OVERVIEW } from './application/ports/marketing-overview.interface.js';
import { MARKETING_RECORDS } from './application/ports/marketing-records.interface.js';
import { OUTCOME_REPOSITORY } from './application/ports/outcome.repository.interface.js';
import { POST_REPOSITORY } from './application/ports/post.repository.interface.js';
import { GetDraftHandler } from './application/queries/get-draft/get-draft.handler.js';
import { GetOptionsHandler } from './application/queries/get-options/get-options.handler.js';
import { GetScorecardHandler } from './application/queries/get-scorecard/get-scorecard.handler.js';
import { ListAgentCampaignsHandler } from './application/queries/list-agent-campaigns/list-agent-campaigns.handler.js';
import { ListDraftsHandler } from './application/queries/list-drafts/list-drafts.handler.js';
import { AdBudgetChanger } from './application/services/ad-budget.changer.js';
import { AdCloser } from './application/services/ad.closer.js';
import { AdDelivery } from './application/services/ad.delivery.js';
import { AdOpener } from './application/services/ad.opener.js';
import { AgentWriteGate } from './application/services/agent-write.gate.js';
import { MarketingMediaFinder } from './application/services/marketing-media.finder.js';
import { PostPublisher } from './application/services/post.publisher.js';
import { UnsentWithdrawer } from './application/services/unsent.withdrawer.js';
import {
  createConversionAccounts,
  createAdPlatforms,
  createFacebookPage,
} from './infrastructure/marketing-accounts.js';
import { AdCampaignModel } from './infrastructure/persistence/ad-campaign.model.js';
import { AdMetricDailyModel } from './infrastructure/persistence/ad-metric-daily.model.js';
import { MarketingAssetModel } from './infrastructure/persistence/marketing-asset.model.js';
import { MarketingBudgetEntryModel } from './infrastructure/persistence/marketing-budget-entry.model.js';
import { MarketingBudgetPeriodModel } from './infrastructure/persistence/marketing-budget-period.model.js';
import { MarketingCampaignModel } from './infrastructure/persistence/marketing-campaign.model.js';
import { MarketingDraftModel } from './infrastructure/persistence/marketing-draft.model.js';
import { MarketingOutcomeModel } from './infrastructure/persistence/marketing-outcome.model.js';
import { MarketingPostModel } from './infrastructure/persistence/marketing-post.model.js';
import { PostMetricDailyModel } from './infrastructure/persistence/post-metric-daily.model.js';
import { SequelizeAdRepository } from './infrastructure/persistence/sequelize-ad.repository.js';
import { SequelizeBudgetLedger } from './infrastructure/persistence/sequelize-budget.ledger.js';
import { SequelizeCampaignRepository } from './infrastructure/persistence/sequelize-campaign.repository.js';
import { SequelizeDraftRepository } from './infrastructure/persistence/sequelize-draft.repository.js';
import { SequelizeGrowthSettingsReader } from './infrastructure/persistence/sequelize-growth-settings.reader.js';
import { SequelizeMarketingOverview } from './infrastructure/persistence/sequelize-marketing.overview.js';
import { SequelizeMarketingRecords } from './infrastructure/persistence/sequelize-marketing.records.js';
import { SequelizeOutcomeRepository } from './infrastructure/persistence/sequelize-outcome.repository.js';
import { SequelizePostRepository } from './infrastructure/persistence/sequelize-post.repository.js';
import { MarketingFacade } from './marketing.facade.js';
import { AdminMarketingDraftsController } from './presentation/admin/admin-marketing-drafts.controller.js';
import { SavePhotoTextHandler } from './application/commands/save-photo-text/save-photo-text.handler.js';
import { PHOTO_ARTIST } from './application/ports/photo-artist.interface.js';
import { PHOTO_DOWNLOAD } from './application/ports/photo-download.interface.js';
import { PHOTO_TEXT_REPOSITORY } from './application/ports/photo-text.repository.interface.js';
import { FindPhotoPlaceHandler } from './application/queries/find-photo-place/find-photo-place.handler.js';
import { GetPhotoTextHandler } from './application/queries/get-photo-text/get-photo-text.handler.js';
import { GetPostedPhotoHandler } from './application/queries/get-posted-photo/get-posted-photo.handler.js';
import { PhotoProductFinder } from './application/services/photo-product.finder.js';
import { PostedPhotos } from './application/services/posted-photos.js';
import { ProductPhotoTextModel } from './infrastructure/persistence/product-photo-text.model.js';
import { SequelizePhotoTextRepository } from './infrastructure/persistence/sequelize-photo-text.repository.js';
import { HttpsPhotoDownload } from './infrastructure/photos/https-photo.download.js';
import { SharpPhotoArtist } from './infrastructure/photos/sharp-photo.artist.js';
import { AdminPhotoTextController } from './presentation/admin/admin-photo-text.controller.js';
import { AdminMarketingController } from './presentation/admin/admin-marketing.controller.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { SendConversionsHandler } from './application/commands/send-conversions/send-conversions.handler.js';
import { NotePurchaseOnOrderPlacedHandler } from './application/event-handlers/note-purchase-on-order-placed.handler.js';
import { CONVERSION_ACCOUNTS } from './application/ports/conversion-account.interface.js';
import { CONVERSION_REPOSITORY } from './application/ports/conversion.repository.interface.js';
import { ConversionEventModel } from './infrastructure/persistence/conversion-event.model.js';
import { SequelizeConversionRepository } from './infrastructure/persistence/sequelize-conversion.repository.js';

@Module({
  imports: [
    CqrsModule,
    PricingModule,
    ProductsModule,
    IdentityModule,
    LoyaltyModule,
    MediaModule,
    OrdersModule,
    SequelizeModule.forFeature([
      MarketingCampaignModel,
      MarketingPostModel,
      MarketingAssetModel,
      MarketingOutcomeModel,
      MarketingBudgetPeriodModel,
      MarketingBudgetEntryModel,
      MarketingDraftModel,
      AdCampaignModel,
      AdMetricDailyModel,
      PostMetricDailyModel,
      ProductPhotoTextModel,
      ConversionEventModel,
    ]),
  ],
  controllers: [AdminPhotoTextController, AdminMarketingDraftsController, AdminMarketingController],
  providers: [
    { provide: AD_PLATFORM_ACCOUNTS, inject: [ConfigService], useFactory: createAdPlatforms },
    { provide: CONVERSION_ACCOUNTS, inject: [ConfigService], useFactory: createConversionAccounts },
    { provide: CONVERSION_REPOSITORY, useClass: SequelizeConversionRepository },
    { provide: FACEBOOK_PAGE, inject: [ConfigService], useFactory: createFacebookPage },
    {
      provide: MARKETING_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IMarketingOptions => ({
        shopPublicUrl: config.get('SHOP_PUBLIC_URL', { infer: true }),
      }),
    },
    { provide: MARKETING_RECORDS, useClass: SequelizeMarketingRecords },
    { provide: PHOTO_TEXT_REPOSITORY, useClass: SequelizePhotoTextRepository },
    { provide: PHOTO_ARTIST, useClass: SharpPhotoArtist },
    { provide: PHOTO_DOWNLOAD, useClass: HttpsPhotoDownload },
    { provide: MARKETING_OVERVIEW, useClass: SequelizeMarketingOverview },
    { provide: GROWTH_SETTINGS_READER, useClass: SequelizeGrowthSettingsReader },
    { provide: BUDGET_LEDGER, useClass: SequelizeBudgetLedger },
    { provide: CAMPAIGN_REPOSITORY, useClass: SequelizeCampaignRepository },
    { provide: DRAFT_REPOSITORY, useClass: SequelizeDraftRepository },
    { provide: POST_REPOSITORY, useClass: SequelizePostRepository },
    { provide: AD_REPOSITORY, useClass: SequelizeAdRepository },
    { provide: OUTCOME_REPOSITORY, useClass: SequelizeOutcomeRepository },
    UnsentWithdrawer,
    AdDelivery,
    AdOpener,
    AdCloser,
    AdBudgetChanger,
    PostPublisher,
    MarketingMediaFinder,
    PostedPhotos,
    PhotoProductFinder,
    AgentWriteGate,
    SaveDraftHandler,
    SavePhotoTextHandler,
    PublishDraftHandler,
    ActivateDraftAdHandler,
    EndDraftHandler,
    PauseAdsHandler,
    EndCampaignHandler,
    AddAssetHandler,
    ApplyAgentWriteHandler,
    UndoAgentWriteHandler,
    RecordOutcomeHandler,
    SyncMetricsHandler,
    FollowUpDeliveriesHandler,
    SendConversionsHandler,
    NotePurchaseOnOrderPlacedHandler,
    GetOptionsHandler,
    GetPhotoTextHandler,
    FindPhotoPlaceHandler,
    GetPostedPhotoHandler,
    GetDraftHandler,
    ListDraftsHandler,
    ListAgentCampaignsHandler,
    GetScorecardHandler,
    MarketingFacade,
  ],
  exports: [MarketingFacade],
})
export class MarketingModule {}
