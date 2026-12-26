import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { AdObjective } from '../../../domain/ads/ad-content.js';
import type { AdStatus } from '../../../domain/ads/ad.entity.js';
import type { AdPlatformName, CampaignKind, GrowthCapability } from '../../../domain/shared/capability.js';
import type { IMarketingDraft } from '../../../domain/drafts/marketing-draft.js';
import type { CampaignObjective, CampaignStatus } from '../../../domain/campaigns/marketing-campaign.js';
import type { PostStatus } from '../../../domain/posts/marketing-post.js';
import type { OutcomeVerdict } from '../../../domain/campaigns/outcome.js';

/** A draft with what became of it; `null` until it was sent. */
export interface IDraftOverview extends IMarketingDraft {
  readonly campaignStatus: CampaignStatus | null;
  readonly adStatus: AdStatus | null;
  readonly postStatus: PostStatus | null;
  /** At Facebook or the ad platform. */
  readonly externalId: string | null;
}

/** A campaign of the agent with everything that belongs to it. */
export interface ICampaignOverview {
  readonly ref: string;
  readonly name: string;
  readonly kind: CampaignKind;
  readonly objective: CampaignObjective;
  readonly status: CampaignStatus;
  readonly channels: readonly GrowthCapability[];
  readonly startsAt: Date | null;
  readonly endsAt: Date | null;
  readonly budgetVnd: number;
  readonly threadId: string | null;
  readonly ads: readonly {
    readonly ref: string;
    readonly platform: AdPlatformName;
    readonly status: AdStatus;
    readonly objective: AdObjective;
    readonly dailyBudgetVnd: number;
    readonly totalBudgetVnd: number;
    readonly spentVnd: number;
    readonly endsAt: Date | null;
  }[];
  readonly posts: readonly {
    readonly ref: string;
    readonly status: PostStatus;
    /** When it went up, or will. */
    readonly at: Date | null;
    readonly link: string | null;
  }[];
  readonly coupons: readonly { readonly code: string; readonly percent: number; readonly isUsable: boolean }[];
  readonly activeDiscounts: number;
}

export interface ICampaignPage extends IPage<ICampaignOverview> {
  /** Ads of the agent that deliver now. */
  readonly activeAds: number;
}

/** This month: the revenue against its target, and what the campaigns of the agent brought and cost. */
export interface IGrowthFigures {
  /** `YYYY-MM`. */
  readonly month: string;
  readonly revenueVnd: number;
  /** `null` while there is neither a target of the owner nor a history to compute one from. */
  readonly targetVnd: number | null;
  /** Whole days that have passed. */
  readonly daysDone: number;
  readonly daysInMonth: number;
  /** Of orders that came through a link or a code of an agent campaign. */
  readonly attributedRevenueVnd: number;
  readonly incrementalProfitVnd: number;
  readonly outcomes: Readonly<Partial<Record<OutcomeVerdict, number>>>;
  readonly spendVnd: number;
  readonly adCapVnd: number;
  readonly platforms: readonly {
    readonly platform: AdPlatformName;
    readonly spendVnd: number;
    readonly conversionValueVnd: number;
  }[];
}

/** What the admin site shows. */
export interface IMarketingOverview {
  /** The latest first. */
  listDrafts(request: IPageRequest): Promise<IPage<IDraftOverview>>;
  findDraft(id: number): Promise<IDraftOverview | null>;
  /** The latest first. */
  listAgentCampaigns(request: IPageRequest, now: Date): Promise<ICampaignPage>;
  readFigures(): Promise<IGrowthFigures>;
}

export const MARKETING_OVERVIEW = Symbol('MARKETING_OVERVIEW');
