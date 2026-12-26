import type { AdObjective, IAdTexts } from '../ads/ad-content.js';
import type { AdPlatformName, GrowthCapability } from '../shared/capability.js';
import type { CampaignObjective } from '../campaigns/marketing-campaign.js';

export interface ICampaignRequest {
  readonly ref: string;
  readonly name: string;
  readonly objective: CampaignObjective;
  readonly channels: readonly GrowthCapability[];
  readonly threadId: string | null;
  readonly startsAt: Date | null;
  readonly days: number;
  readonly budgetVnd: number;
}

/** A picture or video: the first photo of a product, or something staff uploaded, which wins. */
export interface IMediaChoice {
  readonly sku: string | null;
  readonly assetId: number | null;
}

export interface IPostRequest extends IMediaChoice {
  readonly ref: string;
  readonly campaignRef: string | null;
  readonly message: string;
  readonly linkPath: string | null;
  readonly scheduledAt: Date | null;
}

export interface IAdRequest extends IMediaChoice {
  readonly ref: string;
  readonly campaignRef: string;
  readonly platform: AdPlatformName;
  readonly objective: AdObjective;
  readonly dailyBudgetVnd: number;
  readonly days: number;
  readonly startsAt: Date | null;
  readonly linkPath: string;
  readonly texts: IAdTexts;
}

/** What the agent can ask of marketing. */
export type AgentWrite =
  | { readonly kind: 'create_campaign'; readonly campaign: ICampaignRequest }
  | { readonly kind: 'create_post'; readonly post: IPostRequest }
  | { readonly kind: 'create_ad'; readonly ad: IAdRequest }
  | { readonly kind: 'activate_ad' | 'pause_ad'; readonly adRef: string }
  | { readonly kind: 'change_budget'; readonly adRef: string; readonly dailyBudgetVnd: number }
  | { readonly kind: 'change_objective'; readonly adRef: string; readonly objective: AdObjective };

/** How to take a write of the agent back; kept with its recorded action. */
export type AgentUndo =
  | { readonly kind: 'campaign' | 'post' | 'ad' | 'activation'; readonly ref: string }
  | {
      readonly kind: 'budget';
      readonly ref: string;
      readonly dailyBudgetVnd: number;
      readonly totalBudgetVnd: number;
      readonly reservedVnd: number;
    }
  | { readonly kind: 'objective'; readonly ref: string; readonly objective: AdObjective };
