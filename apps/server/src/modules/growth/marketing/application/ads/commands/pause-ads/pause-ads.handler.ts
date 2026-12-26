import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { adsStoppedEvent } from '#events/marketing.events.js';
import type { Ad } from '../../../../domain/ads/ad.entity.js';
import { AD_REPOSITORY, type IAdRepository } from '../../ports/ad.repository.interface.js';
import { type IMarketingRecords, MARKETING_RECORDS } from '../../../shared/ports/marketing-records.interface.js';
import { AdDelivery } from '../../services/ad.delivery.js';
import { type IStoppedAds, PauseAdsCommand } from './pause-ads.command.js';

@CommandHandler(PauseAdsCommand)
export class PauseAdsHandler implements ICommandHandler<PauseAdsCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(MARKETING_RECORDS) private readonly records: IMarketingRecords,
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly delivery: AdDelivery,
  ) {}

  async execute({ adRef, byUserId }: PauseAdsCommand): Promise<IStoppedAds> {
    const paused = await this.unitOfWork.run(async (transaction) => {
      await this.records.serialize(transaction);
      const ads = (await this.lock(adRef, transaction)).filter((ad) => ad.pause());
      for (const ad of ads) await this.ads.save(ad, transaction);
      const stopped = adsStoppedEvent.of({
        cause: adRef === null ? 'agent_ads_paused' : 'ad_paused',
        subject: adRef,
        adCount: ads.length,
        spentVnd: null,
        limitVnd: null,
        byUserId,
      });
      if (ads.length) await this.events.publish([stopped], { transaction });
      return ads;
    });
    return { stoppedAds: paused.length, unconfirmedAds: await this.delivery.stop(paused) };
  }

  private async lock(adRef: string | null, transaction: ITransaction): Promise<Ad[]> {
    if (adRef === null) return this.ads.lockActive({ isOfAgentOnly: true }, transaction);
    const ad = await this.ads.lock(adRef, transaction);
    if (!ad) throw new NotFoundError('The ad was not found.');
    return [ad];
  }
}
