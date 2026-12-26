import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { MediaModule } from '../../catalog/media/index.js';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { LoyaltyModule } from '../../customers/loyalty/index.js';
import { ActivateDraftAdHandler } from './application/drafts/commands/activate-draft-ad/activate-draft-ad.handler.js';
import { AddAssetHandler } from './application/media/commands/add-asset/add-asset.handler.js';
import { ApplyAgentWriteHandler } from './application/agent/commands/apply-agent-write/apply-agent-write.handler.js';
import { EndCampaignHandler } from './application/campaigns/commands/end-campaign/end-campaign.handler.js';
import { EndDraftHandler } from './application/drafts/commands/end-draft/end-draft.handler.js';
import { FollowUpDeliveriesHandler } from './application/campaigns/commands/follow-up-deliveries/follow-up-deliveries.handler.js';
import { PauseAdsHandler } from './application/ads/commands/pause-ads/pause-ads.handler.js';
import { PublishDraftHandler } from './application/drafts/commands/publish-draft/publish-draft.handler.js';
import { RecordOutcomeHandler } from './application/campaigns/commands/record-outcome/record-outcome.handler.js';
import { SaveDraftHandler } from './application/drafts/commands/save-draft/save-draft.handler.js';
import { SyncMetricsHandler } from './application/ads/commands/sync-metrics/sync-metrics.handler.js';
import { UndoAgentWriteHandler } from './application/agent/commands/undo-agent-write/undo-agent-write.handler.js';
import { AD_PLATFORM_ACCOUNTS } from './application/ads/ports/ad-platform.interface.js';
import { AD_REPOSITORY } from './application/ads/ports/ad.repository.interface.js';
import { BUDGET_LEDGER } from './application/ads/ports/budget.ledger.interface.js';
import { CAMPAIGN_REPOSITORY } from './application/campaigns/ports/campaign.repository.interface.js';
import { DRAFT_REPOSITORY } from './application/drafts/ports/draft.repository.interface.js';
import { FACEBOOK_PAGE } from './application/posts/ports/facebook-page.interface.js';
import { GROWTH_SETTINGS_READER } from './application/agent/ports/growth-settings.reader.interface.js';
import { type IMarketingOptions, MARKETING_OPTIONS } from './application/shared/ports/marketing-options.interface.js';
import { MARKETING_OVERVIEW } from './application/campaigns/ports/marketing-overview.interface.js';
import { MARKETING_RECORDS } from './application/shared/ports/marketing-records.interface.js';
import { OUTCOME_REPOSITORY } from './application/campaigns/ports/outcome.repository.interface.js';
import { POST_REPOSITORY } from './application/posts/ports/post.repository.interface.js';
import { GetDraftHandler } from './application/drafts/queries/get-draft/get-draft.handler.js';
import { GetOptionsHandler } from './application/drafts/queries/get-options/get-options.handler.js';
import { GetScorecardHandler } from './application/campaigns/queries/get-scorecard/get-scorecard.handler.js';
import { ListAgentCampaignsHandler } from './application/campaigns/queries/list-agent-campaigns/list-agent-campaigns.handler.js';
import { ListDraftsHandler } from './application/drafts/queries/list-drafts/list-drafts.handler.js';
import { AdBudgetChanger } from './application/ads/services/ad-budget.changer.js';
import { AdCloser } from './application/ads/services/ad.closer.js';
import { AdDelivery } from './application/ads/services/ad.delivery.js';
import { AdOpener } from './application/ads/services/ad.opener.js';
import { AgentWriteGate } from './application/agent/services/agent-write.gate.js';
import { MarketingMediaFinder } from './application/media/services/marketing-media.finder.js';
import { PostPublisher } from './application/posts/services/post.publisher.js';
import { UnsentWithdrawer } from './application/campaigns/services/unsent.withdrawer.js';
import {
  createConversionAccounts,
  createAdPlatforms,
  createFacebookPage,
} from './infrastructure/marketing-accounts.js';
import { AdCampaignModel } from './infrastructure/persistence/ads/ad-campaign.model.js';
import { AdMetricDailyModel } from './infrastructure/persistence/ads/ad-metric-daily.model.js';
import { MarketingAssetModel } from './infrastructure/persistence/media/marketing-asset.model.js';
import { MarketingBudgetEntryModel } from './infrastructure/persistence/ads/marketing-budget-entry.model.js';
import { MarketingBudgetPeriodModel } from './infrastructure/persistence/ads/marketing-budget-period.model.js';
import { MarketingCampaignModel } from './infrastructure/persistence/campaigns/marketing-campaign.model.js';
import { MarketingDraftModel } from './infrastructure/persistence/drafts/marketing-draft.model.js';
import { MarketingOutcomeModel } from './infrastructure/persistence/campaigns/marketing-outcome.model.js';
import { MarketingPostModel } from './infrastructure/persistence/posts/marketing-post.model.js';
import { PostMetricDailyModel } from './infrastructure/persistence/posts/post-metric-daily.model.js';
import { AdRepository } from './infrastructure/persistence/ads/ad.repository.js';
import { BudgetLedger } from './infrastructure/persistence/ads/budget.ledger.js';
import { CampaignRepository } from './infrastructure/persistence/campaigns/campaign.repository.js';
import { DraftRepository } from './infrastructure/persistence/drafts/draft.repository.js';
import { GrowthSettingsReader } from './infrastructure/persistence/agent/growth-settings.reader.js';
import { MarketingOverview } from './infrastructure/persistence/campaigns/marketing.overview.js';
import { MarketingRecords } from './infrastructure/persistence/shared/marketing.records.js';
import { OutcomeRepository } from './infrastructure/persistence/campaigns/outcome.repository.js';
import { PostRepository } from './infrastructure/persistence/posts/post.repository.js';
import { MarketingFacade } from './marketing.facade.js';
import { AdminMarketingDraftsController } from './presentation/admin/admin-marketing-drafts.controller.js';
import { SavePhotoTextHandler } from './application/media/commands/save-photo-text/save-photo-text.handler.js';
import { PHOTO_ARTIST } from './application/media/ports/photo-artist.interface.js';
import { PHOTO_DOWNLOAD } from './application/media/ports/photo-download.interface.js';
import { PHOTO_TEXT_REPOSITORY } from './application/media/ports/photo-text.repository.interface.js';
import { FindPhotoPlaceHandler } from './application/media/queries/find-photo-place/find-photo-place.handler.js';
import { GetPhotoTextHandler } from './application/media/queries/get-photo-text/get-photo-text.handler.js';
import { GetPostedPhotoHandler } from './application/media/queries/get-posted-photo/get-posted-photo.handler.js';
import { PhotoProductFinder } from './application/media/services/photo-product.finder.js';
import { PostedPhotos } from './application/media/services/posted-photos.js';
import { ProductPhotoTextModel } from './infrastructure/persistence/media/product-photo-text.model.js';
import { PhotoTextRepository } from './infrastructure/persistence/media/photo-text.repository.js';
import { PhotoDownload } from './infrastructure/photos/photo.download.js';
import { PhotoArtist } from './infrastructure/photos/photo.artist.js';
import { AdminPhotoTextController } from './presentation/admin/admin-photo-text.controller.js';
import { AdminMarketingController } from './presentation/admin/admin-marketing.controller.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { SendConversionsHandler } from './application/conversions/commands/send-conversions/send-conversions.handler.js';
import { NotePurchaseOnOrderPlacedHandler } from './application/conversions/event-handlers/note-purchase-on-order-placed.handler.js';
import { CONVERSION_ACCOUNTS } from './application/conversions/ports/conversion-account.interface.js';
import { CONVERSION_REPOSITORY } from './application/conversions/ports/conversion.repository.interface.js';
import { ConversionEventModel } from './infrastructure/persistence/conversions/conversion-event.model.js';
import { ConversionRepository } from './infrastructure/persistence/conversions/conversion.repository.js';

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
    { provide: CONVERSION_REPOSITORY, useClass: ConversionRepository },
    { provide: FACEBOOK_PAGE, inject: [ConfigService], useFactory: createFacebookPage },
    {
      provide: MARKETING_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IMarketingOptions => ({
        shopPublicUrl: config.get('SHOP_PUBLIC_URL', { infer: true }),
      }),
    },
    { provide: MARKETING_RECORDS, useClass: MarketingRecords },
    { provide: PHOTO_TEXT_REPOSITORY, useClass: PhotoTextRepository },
    { provide: PHOTO_ARTIST, useClass: PhotoArtist },
    { provide: PHOTO_DOWNLOAD, useClass: PhotoDownload },
    { provide: MARKETING_OVERVIEW, useClass: MarketingOverview },
    { provide: GROWTH_SETTINGS_READER, useClass: GrowthSettingsReader },
    { provide: BUDGET_LEDGER, useClass: BudgetLedger },
    { provide: CAMPAIGN_REPOSITORY, useClass: CampaignRepository },
    { provide: DRAFT_REPOSITORY, useClass: DraftRepository },
    { provide: POST_REPOSITORY, useClass: PostRepository },
    { provide: AD_REPOSITORY, useClass: AdRepository },
    { provide: OUTCOME_REPOSITORY, useClass: OutcomeRepository },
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
