import { Inject, Injectable, Logger } from '@nestjs/common';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import type { AdObjective } from '../../../domain/ads/ad-content.js';
import { type Ad, type IPlatformIds, requireIds } from '../../../domain/ads/ad.entity.js';
import type { AdPlatformName } from '../../../domain/shared/capability.js';
import { notConnected, PlatformError } from '../../../domain/shared/platform.error.js';
import { adLink } from '../../../domain/campaigns/tracked-link.js';
import { AD_PLATFORM_ACCOUNTS, type AdPlatforms, type IAdSpec } from '../ports/ad-platform.interface.js';
import { AD_REPOSITORY, type IAdRepository } from '../ports/ad.repository.interface.js';
import { type IMarketingOptions, MARKETING_OPTIONS } from '../../shared/ports/marketing-options.interface.js';
import { UnsentWithdrawer } from '../../campaigns/services/unsent.withdrawer.js';

/**
 * Makes the platforms follow what is written here. The row always comes first and no transaction is open during a call:
 * whatever happens in between, an ad that must not deliver is stopped, now or by the next `follow-up` job.
 */
@Injectable()
export class AdDelivery {
  private readonly logger = new Logger(AdDelivery.name);

  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    @Inject(AD_PLATFORM_ACCOUNTS) private readonly accounts: AdPlatforms,
    @Inject(MARKETING_OPTIONS) private readonly options: IMarketingOptions,
    private readonly withdrawer: UnsentWithdrawer,
  ) {}

  /** Before anything is written for an ad there. */
  assertConnected(platform: AdPlatformName): void {
    if (this.accounts[platform].mode === 'off') throw notConnected(platform);
  }

  /** For an ad that was just saved with its budget. When the platform does not create it, both are taken back. */
  async create(ad: Ad): Promise<void> {
    const { ref, platform } = ad.props;
    try {
      const ids = await this.accounts[platform].createPaused(this.specOf(ad));
      await this.change(ref, (current) => {
        current.attach(ids);
      });
    } catch (error) {
      await this.withdrawer.withdrawAd(ref);
      throw error;
    }
  }

  /** For an ad that is `active` here. */
  async start(ref: string): Promise<void> {
    const ad = await this.require(ref);
    const account = this.accounts[ad.props.platform];
    try {
      await account.activate(requireIds(ad));
    } catch (error) {
      await this.change(ref, (current) => {
        current.undoActivation();
      });
      throw error;
    }
    // Somebody stopped it while the platform started it.
    const current = await this.ads.find(ref);
    if (current?.props.status !== 'active') await account.pause(requireIds(ad));
  }

  /**
   * For ads that are stopped here. One the platform does not confirm stays marked, and the job tries again. Answers how
   * many those are.
   */
  async stop(ads: readonly Ad[]): Promise<number> {
    let unconfirmed = 0;
    for (const { props } of ads) {
      if (!props.isStopPending) continue;
      try {
        if (props.ids) await this.accounts[props.platform].pause(props.ids);
        await this.change(props.ref, (current) => {
          current.confirmStop();
        });
      } catch (error) {
        if (!(error instanceof PlatformError)) throw error;
        this.logger.warn({ err: error, adRef: props.ref }, 'The platform did not confirm that an ad stopped');
        unconfirmed += 1;
      }
    }
    return unconfirmed;
  }

  async setDailyBudget(ad: Ad, dailyBudgetVnd: number): Promise<void> {
    if (!ad.isClosed) await this.accounts[ad.props.platform].setDailyBudget(requireIds(ad), dailyBudgetVnd);
  }

  /** Meta and TikTok replace the campaign for this; the new one delivers when the old one did. */
  async switchObjective(ref: string, objective: AdObjective): Promise<void> {
    const ad = await this.require(ref);
    const ids = ad.isClosed ? null : await this.replace(ad, objective);
    const changed = await this.change(ref, (current) => {
      current.setObjective(objective, ids);
    });
    if (ids && changed.props.status === 'active') await this.start(ref);
  }

  private async replace(ad: Ad, objective: AdObjective): Promise<IPlatformIds | null> {
    const { ref, platform } = ad.props;
    try {
      return await this.accounts[platform].setObjective(requireIds(ad), { ...this.specOf(ad), objective });
    } catch (error) {
      // The old campaign may be paused already, so the ad counts as paused until somebody starts it again.
      await this.change(ref, (current) => {
        current.undoActivation();
      });
      throw error;
    }
  }

  private async require(ref: string): Promise<Ad> {
    const ad = await this.ads.find(ref);
    if (!ad) throw new NotFoundError('The ad was not found.');
    return ad;
  }

  private change(ref: string, apply: (ad: Ad) => void): Promise<Ad> {
    return this.unitOfWork.run(async (transaction: ITransaction) => {
      const ad = await this.ads.lock(ref, transaction);
      if (!ad) throw new NotFoundError('The ad was not found.');
      apply(ad);
      await this.ads.save(ad, transaction);
      return ad;
    });
  }

  private specOf({ props }: Ad): IAdSpec {
    const { ref, campaignRef, platform, objective, dailyBudgetVnd, startsAt, endsAt, creative, linkPath: path } = props;
    const campaign = campaignRef ?? ref;
    return {
      ref,
      name: `${campaignRef ?? 'agent'} ${ref}`,
      objective,
      dailyBudgetVnd,
      startsAt,
      endsAt,
      creative,
      landingUrl: adLink(this.options.shopPublicUrl, { platform, path, campaign, ref }),
    };
  }
}
