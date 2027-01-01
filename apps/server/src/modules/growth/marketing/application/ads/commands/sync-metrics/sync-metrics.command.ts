import { Command } from '@nestjs/cqrs';

export interface ISyncedMetrics {
  readonly syncedAds: number;
  readonly syncedPosts: number;
  /** Planned posts whose time has come. */
  readonly publishedPosts: number;
  /** Because the ads together spent more than the cap of the month. */
  readonly pausedAds: number;
  /** References of ads and posts whose platform did not answer. */
  readonly failed: readonly string[];
}

/**
 * Reads what the platforms report, books what the ads spent, and stops ads that used up their budget or the cap of the
 * month.
 */
export class SyncMetricsCommand extends Command<ISyncedMetrics> {
  constructor(
    /** Today and the days before it; platforms correct their numbers afterwards. */
    readonly lookbackDays: number,
  ) {
    super();
  }
}
