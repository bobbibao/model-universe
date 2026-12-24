/**
 * `publishing` until the Page answered; `unconfirmed` when it did not: the post may be up, so it is never sent again
 * without a person.
 */
export type PostStatus = 'publishing' | 'scheduled' | 'published' | 'unconfirmed' | 'removed' | 'failed';

/** A post on the shop's Facebook Page. */
export interface IMarketingPost {
  readonly ref: string;
  readonly campaignRef: string | null;
  readonly message: string;
  /** Into the shop, with the campaign in it. */
  readonly link: string | null;
  /** The first one of a post with several. */
  readonly imageUrl: string | null;
  readonly status: PostStatus;
  /** `null` for one that goes out at once. */
  readonly scheduledAt: Date | null;
  readonly publishedAt: Date | null;
  readonly externalId: string | null;
  readonly agentActionId: number | null;
}

const MINUTE_MS = 60_000;
/** Facebook takes a schedule from 10 minutes on. */
export const MIN_SCHEDULE_MS = 10 * MINUTE_MS;
export const MAX_SCHEDULE_MS = 30 * 24 * 60 * MINUTE_MS;

/** When a post goes out: as planned when that is far enough ahead, otherwise now. */
export const publishTime = (scheduledAt: Date | null, now: Date): Date =>
  scheduledAt && scheduledAt.getTime() >= now.getTime() + MIN_SCHEDULE_MS ? scheduledAt : now;
