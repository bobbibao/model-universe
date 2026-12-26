import type { AdObjective, IAdTexts } from '../ads/ad-content.js';
import type { AdPlatformName } from '../shared/capability.js';

export const MARKETING_CHANNELS = ['facebook', 'meta', 'google', 'tiktok'] as const;
export type MarketingChannel = (typeof MARKETING_CHANNELS)[number];

/** `submitted` once it was sent; from then on its campaign, post and ad tell the state. */
export type DraftStatus = 'draft' | 'submitted';

/** What an admin prepares before it becomes a post or an ad; anything may still be missing. */
export interface IDraftContent {
  readonly name: string;
  readonly channel: MarketingChannel;
  readonly objective: AdObjective;
  /** What the texts should say, for whom and how. */
  readonly brief: string;
  readonly audience: string;
  readonly tone: string;
  readonly linkPath: string;
  readonly skus: readonly string[];
  /** `product:<sku>`, `image:<id>` or `asset:<id>`, in the order they are shown; never an address. */
  readonly mediaKeys: readonly string[];
  readonly scheduledAt: Date | null;
  readonly startsAt: Date | null;
  readonly dailyBudgetVnd: number;
  readonly durationDays: number;
  readonly message: string;
  readonly headline: string;
  readonly primaryText: string;
  readonly headlines: readonly string[];
  readonly descriptions: readonly string[];
  readonly keywords: readonly string[];
  readonly adText: string;
}

export interface IMarketingDraft {
  readonly id: number;
  /** `adm-…`, of its campaign too. */
  readonly ref: string;
  readonly createdByUserId: number;
  readonly status: DraftStatus;
  readonly content: IDraftContent;
  readonly updatedAt: Date;
}

/** The post or ad of a draft has the reference of the draft in its own. */
export const postRefOf = (draftRef: string): string => `${draftRef}-post`;
export const adRefOf = (draftRef: string): string => `${draftRef}-ad`;

export const adPlatformOf = ({ channel }: IDraftContent): AdPlatformName | null =>
  channel === 'facebook' ? null : channel;

const known = (text: string): string | null => (text === '' ? null : text);

export const textsOf = (content: IDraftContent): IAdTexts => ({
  headline: known(content.headline),
  primaryText: known(content.primaryText),
  headlines: content.headlines,
  descriptions: content.descriptions,
  keywords: content.keywords,
  adText: known(content.adText),
});
