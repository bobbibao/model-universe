import type { PlatformMode } from '../../ads/ports/ad-platform.interface.js';

export interface IPagePost {
  readonly message: string;
  readonly link: string | null;
  readonly imageUrls: readonly string[];
  /** `null`: now. */
  readonly scheduledAt: Date | null;
}

/** Of a post since it went up. */
export interface IPostTotals {
  readonly impressions: number;
  readonly reach: number;
  readonly engagements: number;
  readonly clicks: number;
}

/** The shop's Facebook Page. Every method throws `PlatformError` when Facebook refuses or does not answer. */
export interface IFacebookPage {
  readonly mode: PlatformMode;
  /** Answers with the id of the post. */
  publish(post: IPagePost): Promise<string>;
  /** Also a post that is only planned. */
  remove(externalId: string): Promise<void>;
  readTotals(externalId: string, publishedAt: Date, now: Date): Promise<IPostTotals>;
}

export const FACEBOOK_PAGE = Symbol('FACEBOOK_PAGE');
