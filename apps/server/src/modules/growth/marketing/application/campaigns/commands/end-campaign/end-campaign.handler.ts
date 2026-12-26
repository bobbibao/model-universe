import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { adsStoppedEvent } from '#events/marketing.events.js';
import { PricingFacade } from '../../../../../../catalog/pricing/index.js';
import { LoyaltyFacade } from '../../../../../../customers/loyalty/index.js';
import { isCampaignClosed } from '../../../../domain/campaigns/marketing-campaign.js';
import { AD_REPOSITORY, type IAdRepository } from '../../../ads/ports/ad.repository.interface.js';
import { CAMPAIGN_REPOSITORY, type ICampaignRepository } from '../../ports/campaign.repository.interface.js';
import { type IMarketingRecords, MARKETING_RECORDS } from '../../../shared/ports/marketing-records.interface.js';
import { AdCloser } from '../../../ads/services/ad.closer.js';
import { AdDelivery } from '../../../ads/services/ad.delivery.js';
import { EndCampaignCommand, type IEndedCampaign } from './end-campaign.command.js';

@CommandHandler(EndCampaignCommand)
export class EndCampaignHandler implements ICommandHandler<EndCampaignCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(MARKETING_RECORDS) private readonly records: IMarketingRecords,
    @Inject(CAMPAIGN_REPOSITORY) private readonly campaigns: ICampaignRepository,
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly pricing: PricingFacade,
    private readonly loyalty: LoyaltyFacade,
    private readonly closer: AdCloser,
    private readonly delivery: AdDelivery,
  ) {}

  async execute({ campaignRef, byUserId }: EndCampaignCommand): Promise<IEndedCampaign> {
    const { ads, ...ended } = await this.unitOfWork.run(async (transaction) => {
      await this.records.serialize(transaction);
      const campaign = await this.campaigns.lock(campaignRef, transaction);
      if (!campaign) throw new NotFoundError('The campaign was not found.');
      const endedCoupons = await this.loyalty.endCampaignCoupons(campaignRef, transaction);
      const endedDiscounts = await this.pricing.endDiscounts(campaignRef, transaction);
      const open = await this.ads.lockOpenOfCampaign(campaignRef, transaction);
      for (const ad of open) await this.closer.close(ad, 'ended', transaction);
      if (!isCampaignClosed(campaign.status)) {
        await this.campaigns.setStatus(campaignRef, 'ended', transaction);
        const stopped = adsStoppedEvent.of({
          cause: 'campaign_ended',
          subject: campaignRef,
          adCount: open.length,
          spentVnd: null,
          limitVnd: null,
          byUserId,
        });
        await this.events.publish([stopped], { transaction });
      }
      return { ads: open, endedCoupons, endedDiscounts };
    });
    return { ...ended, stoppedAds: ads.length, unconfirmedAds: await this.delivery.stop(ads) };
  }
}
