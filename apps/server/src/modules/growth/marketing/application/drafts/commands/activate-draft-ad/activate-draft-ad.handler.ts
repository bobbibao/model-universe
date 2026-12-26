import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { isCampaignClosed } from '../../../../domain/campaigns/marketing-campaign.js';
import { adRefOf } from '../../../../domain/drafts/marketing-draft.js';
import { AD_REPOSITORY, type IAdRepository } from '../../../ads/ports/ad.repository.interface.js';
import {
  CAMPAIGN_REPOSITORY,
  type ICampaignRepository,
} from '../../../campaigns/ports/campaign.repository.interface.js';
import { DRAFT_REPOSITORY, type IDraftRepository } from '../../ports/draft.repository.interface.js';
import { type IMarketingRecords, MARKETING_RECORDS } from '../../../shared/ports/marketing-records.interface.js';
import { AdDelivery } from '../../../ads/services/ad.delivery.js';
import { ActivateDraftAdCommand } from './activate-draft-ad.command.js';

@CommandHandler(ActivateDraftAdCommand)
export class ActivateDraftAdHandler implements ICommandHandler<ActivateDraftAdCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(MARKETING_RECORDS) private readonly records: IMarketingRecords,
    @Inject(DRAFT_REPOSITORY) private readonly drafts: IDraftRepository,
    @Inject(CAMPAIGN_REPOSITORY) private readonly campaigns: ICampaignRepository,
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    private readonly delivery: AdDelivery,
  ) {}

  async execute({ draftId }: ActivateDraftAdCommand): Promise<void> {
    const draft = await this.drafts.find(draftId);
    if (draft?.status !== 'submitted') throw new NotFoundError('No campaign was sent from this draft.');
    const adRef = adRefOf(draft.ref);
    const isStarting = await this.unitOfWork.run((transaction) => this.activate(draft.ref, adRef, transaction));
    if (isStarting) await this.delivery.start(adRef);
    await this.unitOfWork.run(async (transaction) => {
      const campaign = await this.campaigns.lock(draft.ref, transaction);
      if (campaign && !isCampaignClosed(campaign.status))
        await this.campaigns.setStatus(draft.ref, 'active', transaction);
    });
  }

  private async activate(campaignRef: string, adRef: string, transaction: ITransaction): Promise<boolean> {
    await this.records.serialize(transaction);
    const campaign = await this.campaigns.lock(campaignRef, transaction);
    const ad = await this.ads.lock(adRef, transaction);
    if (!ad) throw new NotFoundError('This draft has no ad.');
    if (!campaign || isCampaignClosed(campaign.status))
      throw new ConflictError('The campaign has ended.', { reason: 'CAMPAIGN_CLOSED' });
    const isStarting = ad.activate(new Date());
    await this.ads.save(ad, transaction);
    return isStarting;
  }
}
