import { businessDay } from '#common/domain/business-day.js';
import type { IAdDay, IAdDelivery, IAdPlatform, IAdSpec } from '../../application/ads/ports/ad-platform.interface.js';
import type { IPlatformIds } from '../../domain/ads/ad.entity.js';
import type { AdPlatformName } from '../../domain/shared/capability.js';
import { daysBetween, roll } from './simulated-numbers.js';

const AVERAGE_ORDER_VND = 600_000;

/** Nothing leaves the server. The numbers follow from the budget of the ad, the same for the same ad and day. */
export class SimulatedAdPlatform implements IAdPlatform {
  readonly mode = 'fake';

  constructor(private readonly platform: AdPlatformName) {}

  createPaused({ ref }: IAdSpec): Promise<IPlatformIds> {
    return Promise.resolve({ externalId: `fake-${this.platform}-${ref}`, platformData: {} });
  }

  activate(): Promise<void> {
    return Promise.resolve();
  }

  pause(): Promise<void> {
    return Promise.resolve();
  }

  setDailyBudget(): Promise<void> {
    return Promise.resolve();
  }

  setObjective(): Promise<null> {
    return Promise.resolve(null);
  }

  /** 70 to 100% of the daily budget on every day it ran, together never more than its total. */
  listDays({ ids, since, until, dailyBudgetVnd, totalBudgetVnd, ...ad }: IAdDelivery): Promise<IAdDay[]> {
    const lastDay = businessDay(ad.endsAt);
    let leftVnd = totalBudgetVnd;
    const days = daysBetween(businessDay(ad.activatedAt), until < lastDay ? until : lastDay).map((date): IAdDay => {
      const share = 0.7 + (0.3 * roll(ids.externalId, date)) / 1000;
      const spendVnd = Math.min(Math.round((dailyBudgetVnd * share) / 1000) * 1000, leftVnd);
      leftVnd -= spendVnd;
      const clicks = Math.floor(spendVnd / (3000 + roll(ids.externalId, date, 'click') * 3));
      const conversions = Math.round(clicks * (0.02 + roll(ids.externalId, date, 'conversion') / 50_000));
      return {
        date,
        impressions: clicks * 40,
        clicks,
        spendVnd,
        conversions,
        conversionValueVnd: conversions * AVERAGE_ORDER_VND,
      };
    });
    return Promise.resolve(days.filter(({ date }) => date >= since));
  }
}
