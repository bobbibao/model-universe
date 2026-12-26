import { randomUUID } from 'node:crypto';
import { businessDay } from '#common/domain/business-day.js';
import type { IFacebookPage, IPostTotals } from '../../application/posts/ports/facebook-page.interface.js';
import { daysBetween, roll } from './simulated-numbers.js';

/** Nothing leaves the server. Every day after the first, a post is seen half as often as the day before. */
export class SimulatedFacebookPage implements IFacebookPage {
  readonly mode = 'fake';

  publish(): Promise<string> {
    return Promise.resolve(`fake-post-${randomUUID()}`);
  }

  remove(): Promise<void> {
    return Promise.resolve();
  }

  readTotals(externalId: string, publishedAt: Date, now: Date): Promise<IPostTotals> {
    const firstDay = 300 + roll(externalId) * 1.2;
    const views = daysBetween(businessDay(publishedAt), businessDay(now)).reduce(
      (total, _day, index) => total + firstDay / 2 ** index,
      0,
    );
    return Promise.resolve({
      impressions: Math.round(views),
      reach: Math.round(views * 0.7),
      engagements: Math.round(views * 0.03),
      clicks: Math.round(views * 0.01),
    });
  }
}
