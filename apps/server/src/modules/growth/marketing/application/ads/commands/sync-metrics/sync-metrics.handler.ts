import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { addDays, businessDay } from '#common/domain/business-day.js';
import { adsStoppedEvent } from '#events/marketing.events.js';
import { type Ad, requireIds } from '../../../../domain/ads/ad.entity.js';
import { DAY_MS } from '../../../../domain/ads/budget.policy.js';
import { PlatformError } from '../../../../domain/shared/platform.error.js';
import { AD_PLATFORM_ACCOUNTS, type AdPlatforms, type IAdDay } from '../../ports/ad-platform.interface.js';
import { AD_REPOSITORY, type IAdRepository } from '../../ports/ad.repository.interface.js';
import { BUDGET_LEDGER, type IBudgetLedger } from '../../ports/budget.ledger.interface.js';
import { FACEBOOK_PAGE, type IFacebookPage } from '../../../posts/ports/facebook-page.interface.js';
import { type IMarketingRecords, MARKETING_RECORDS } from '../../../shared/ports/marketing-records.interface.js';
import { type IPostRepository, POST_REPOSITORY } from '../../../posts/ports/post.repository.interface.js';
import { AdCloser } from '../../services/ad.closer.js';
import { AdDelivery } from '../../services/ad.delivery.js';
import { type ISyncedMetrics, SyncMetricsCommand } from './sync-metrics.command.js';

/** A post is measured for a week; older ones are not read again. */
const POST_WINDOW_MS = 30 * DAY_MS;

@CommandHandler(SyncMetricsCommand)
export class SyncMetricsHandler implements ICommandHandler<SyncMetricsCommand> {
  private readonly logger = new Logger(SyncMetricsHandler.name);

  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(MARKETING_RECORDS) private readonly records: IMarketingRecords,
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    @Inject(POST_REPOSITORY) private readonly posts: IPostRepository,
    @Inject(BUDGET_LEDGER) private readonly ledger: IBudgetLedger,
    @Inject(AD_PLATFORM_ACCOUNTS) private readonly accounts: AdPlatforms,
    @Inject(FACEBOOK_PAGE) private readonly page: IFacebookPage,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly closer: AdCloser,
    private readonly delivery: AdDelivery,
  ) {}

  async execute({ lookbackDays }: SyncMetricsCommand): Promise<ISyncedMetrics> {
    const now = new Date();
    const today = businessDay(now);
    const publishedPosts = await this.posts.markDuePublished(now);
    const ads = await this.ads.listDelivered(new Date(now.getTime() - (lookbackDays + 1) * DAY_MS));
    const posts = await this.posts.listPublished(new Date(now.getTime() - POST_WINDOW_MS));
    const failed: string[] = [];
    // One platform that does not answer never keeps the others from being checked.
    for (const ad of ads)
      await this.attempt(ad.props.ref, failed, () => this.syncAd(ad, addDays(today, 1 - lookbackDays), today, now));
    const failedAds = failed.length;
    for (const { ref, externalId, publishedAt } of posts)
      await this.attempt(ref, failed, async () => {
        const totals = await this.page.readTotals(externalId ?? '', publishedAt ?? now, now);
        await this.posts.saveTotals(ref, today, totals);
      });
    return {
      syncedAds: ads.length - failedAds,
      syncedPosts: posts.length - (failed.length - failedAds),
      publishedPosts,
      pausedAds: await this.enforceMonthlyCap(now),
      failed,
    };
  }

  private async attempt(ref: string, failed: string[], sync: () => Promise<void>): Promise<void> {
    try {
      await sync();
    } catch (error) {
      if (!(error instanceof PlatformError)) throw error;
      this.logger.warn({ err: error, ref }, 'The numbers of an ad or post could not be read');
      failed.push(ref);
    }
  }

  private async syncAd(ad: Ad, since: string, until: string, now: Date): Promise<void> {
    const { ref, platform, dailyBudgetVnd, totalBudgetVnd, activatedAt, endsAt } = ad.props;
    const days = await this.accounts[platform].listDays({
      ref,
      ids: requireIds(ad),
      since,
      until,
      dailyBudgetVnd,
      totalBudgetVnd,
      activatedAt: activatedAt ?? now,
      endsAt,
    });
    const ended = await this.unitOfWork.run((transaction) => this.book(ref, days, now, transaction));
    if (ended) await this.delivery.stop([ended]);
  }

  /** The ad when it ended with this. */
  private async book(ref: string, days: readonly IAdDay[], now: Date, transaction: ITransaction): Promise<Ad | null> {
    const ad = await this.ads.lock(ref, transaction);
    if (!ad) return null;
    const spentBeforeVnd = await this.ledger.spentByAd(ref, transaction);
    let spentVnd = spentBeforeVnd;
    for (const day of days) {
      const addedVnd = await this.ads.saveDay(ad, day, transaction);
      if (addedVnd <= 0) continue;
      await this.ledger.recordSpend(ref, addedVnd, day.date, transaction);
      spentVnd += addedVnd;
    }
    const { totalBudgetVnd: limitVnd, endsAt } = ad.props;
    const isEnding = !ad.isClosed && (spentVnd >= limitVnd || endsAt <= now);
    if (isEnding) await this.closer.close(ad, 'ended', transaction);
    if (spentVnd > limitVnd && spentBeforeVnd <= limitVnd) {
      const overspent = adsStoppedEvent.of({
        cause: 'ad_overspent',
        subject: ref,
        adCount: isEnding ? 1 : 0,
        spentVnd,
        limitVnd,
        byUserId: null,
      });
      await this.events.publish([overspent], { transaction });
    }
    return isEnding ? ad : null;
  }

  private async enforceMonthlyCap(now: Date): Promise<number> {
    const paused = await this.unitOfWork.run(async (transaction) => {
      await this.records.serialize(transaction);
      const ads = await this.ads.lockActive({ isOfAgentOnly: false }, transaction);
      const { spentVnd, capVnd: limitVnd } = await this.ledger.read(now, transaction);
      if (spentVnd <= limitVnd || !ads.length) return [];
      for (const ad of ads) {
        ad.pause();
        await this.ads.save(ad, transaction);
      }
      const overspent = adsStoppedEvent.of({
        cause: 'month_overspent',
        subject: businessDay(now).slice(0, 'YYYY-MM'.length),
        adCount: ads.length,
        spentVnd,
        limitVnd,
        byUserId: null,
      });
      await this.events.publish([overspent], { transaction });
      return ads;
    });
    await this.delivery.stop(paused);
    return paused.length;
  }
}
