import { businessDay } from '#common/domain/business-day.js';
import type { IAdProps } from '../ads/ad.entity.js';
import type { AgentWrite, IAdRequest, ICampaignRequest, IMediaChoice, IPostRequest } from './agent-write.js';
import { daysLeft, type IMonthlyBudget, remainingVnd } from '../ads/budget.policy.js';
import { adCapability, type AdPlatformName, type GrowthCapability } from '../shared/capability.js';
import type { IGrowthSettings } from './growth-settings.js';
import type { CampaignStatus } from '../campaigns/marketing-campaign.js';
import { MAX_SCHEDULE_MS, publishTime } from '../posts/marketing-post.js';

// The rules for what the agent writes, the same as in the agent itself: packages/contracts/test-vectors/limits pins both.

const POSTS_PER_DAY = 2;
const POST_SPACING_MS = 4 * 3_600_000;

/** Without a grant of a person, a write runs only in `auto_low` and inside these. */
const LOW_CAMPAIGN_BUDGET_VND = 1_500_000;
const LOW_AD_DAILY_VND = 300_000;
const LOW_AD_TOTAL_VND = 1_500_000;
const LOW_AD_DAYS = 5;

/** A number with a percent or money unit: a post that says one is an offer and needs a person. */
const PRICE_CLAIM = /\d\s*(?:%|phần trăm|₫|vnđ|vnd|đ|k|nghìn|ngàn|triệu|tr)|\b\d+m\d{1,3}\b/i;

type AdFacts = Pick<
  IAdProps,
  'ref' | 'campaignRef' | 'platform' | 'status' | 'dailyBudgetVnd' | 'totalBudgetVnd' | 'endsAt'
>;
interface ICampaignFacts {
  readonly ref: string;
  readonly budgetVnd: number;
  readonly status: CampaignStatus;
}

/** Marketing as the rules see it, read while no other write runs. */
export interface IMarketingState {
  readonly now: Date;
  readonly settings: IGrowthSettings;
  readonly campaigns: readonly ICampaignFacts[];
  readonly ads: readonly AdFacts[];
  /** Up or planned, of the last month and later. */
  readonly posts: readonly { readonly ref: string; readonly at: Date }[];
  readonly assets: readonly { readonly id: number; readonly kind: 'image' | 'video' }[];
  /** Of the products the write names, those the shop sells itself. */
  readonly knownSkus: ReadonlySet<string>;
  readonly budget: IMonthlyBudget;
  /** Where the result of a campaign was measured before. */
  readonly measuredPlatforms: ReadonlySet<AdPlatformName>;
}

type RefusalCode =
  'agent_disabled' | 'approval_required' | 'not_found' | 'overlap' | 'budget_exceeded' | 'limit_exceeded';
export interface IWriteRefusal {
  readonly code: RefusalCode;
  readonly reason?: string;
  readonly detail: string;
}
export type WriteApproval = 'grant' | 'auto_low' | 'protective';
export type WriteDecision =
  | {
      readonly isAllowed: true;
      readonly approval: WriteApproval;
      readonly capabilities: readonly GrowthCapability[];
    }
  | { readonly isAllowed: false; readonly refusal: IWriteRefusal };

const refusal = (code: RefusalCode, detail: string, reason?: string): IWriteRefusal => ({
  code,
  detail,
  ...(reason !== undefined && { reason }),
});

const isAdClosed = ({ status, endsAt }: AdFacts, now: Date): boolean =>
  status === 'ended' || status === 'reverted' || endsAt <= now;

const extraVnd = ({ dailyBudgetVnd, endsAt }: AdFacts, newDailyVnd: number, now: Date): number =>
  Math.max(0, newDailyVnd - dailyBudgetVnd) * daysLeft(now, endsAt);

/** Pausing and lowering a budget are always allowed: they only take risk away. */
const isProtective = (write: AgentWrite, ad: AdFacts | undefined): boolean =>
  write.kind === 'pause_ad' ||
  (write.kind === 'change_budget' && ad !== undefined && write.dailyBudgetVnd <= ad.dailyBudgetVnd);

const capabilitiesOf = (write: AgentWrite, ad: AdFacts | undefined): readonly GrowthCapability[] => {
  if (write.kind === 'create_campaign') return write.campaign.channels;
  if (write.kind === 'create_post') return ['facebook_post'];
  if (write.kind === 'create_ad') return [adCapability(write.ad.platform)];
  return ad ? [adCapability(ad.platform)] : [];
};

const isLowAd = (
  {
    platform,
    dailyVnd,
    totalVnd,
    days,
  }: Readonly<Record<'dailyVnd' | 'totalVnd' | 'days', number>> & {
    readonly platform: AdPlatformName;
  },
  { measuredPlatforms }: IMarketingState,
): boolean =>
  dailyVnd <= LOW_AD_DAILY_VND &&
  totalVnd <= LOW_AD_TOTAL_VND &&
  days <= LOW_AD_DAYS &&
  // The first campaign on a platform is always for a person to decide.
  measuredPlatforms.has(platform);

const isLowRisk = (write: AgentWrite, ad: AdFacts | undefined, state: IMarketingState): boolean => {
  switch (write.kind) {
    case 'create_campaign':
      return write.campaign.budgetVnd <= LOW_CAMPAIGN_BUDGET_VND;
    case 'create_post':
      return !PRICE_CLAIM.test(write.post.message);
    case 'create_ad': {
      const { platform, dailyBudgetVnd: dailyVnd, days } = write.ad;
      return isLowAd({ platform, dailyVnd, totalVnd: dailyVnd * days, days }, state);
    }
    case 'activate_ad': {
      if (!ad) return false;
      const { platform, dailyBudgetVnd: dailyVnd, totalBudgetVnd: totalVnd } = ad;
      return isLowAd({ platform, dailyVnd, totalVnd, days: Math.ceil(totalVnd / dailyVnd) }, state);
    }
    case 'change_budget': {
      if (!ad) return false;
      const { dailyBudgetVnd: dailyVnd } = write;
      const totalVnd = ad.totalBudgetVnd + extraVnd(ad, dailyVnd, state.now);
      return isLowAd({ platform: ad.platform, dailyVnd, totalVnd, days: 0 }, state);
    }
    case 'change_objective':
    case 'pause_ad':
      return false;
  }
};

/** Why nobody has to be asked: the owner's modes and the low-risk caps. The first of `off`, `shadow`, `ask` decides. */
const missingApproval = (
  write: AgentWrite,
  ad: AdFacts | undefined,
  capabilities: readonly GrowthCapability[],
  state: IMarketingState,
): IWriteRefusal | null => {
  const modes = new Set(capabilities.map((capability) => state.settings.modes[capability]));
  const mode = (['off', 'shadow', 'ask'] as const).find((name) => modes.has(name));
  if (mode) return refusal('approval_required', `no approval grant and a capability is in ${mode}`, mode);
  if (!isLowRisk(write, ad, state))
    return refusal('approval_required', 'no approval grant and above the low-risk caps', 'above_low_caps');
  return null;
};

const campaignProblem = (campaign: ICampaignRequest, { campaigns, settings }: IMarketingState) => {
  if (campaigns.some(({ ref }) => ref === campaign.ref))
    return refusal('overlap', `campaign ${campaign.ref} exists`, 'ref_taken');
  const capVnd = settings.perCampaignCapVnd;
  if (campaign.budgetVnd > capVnd)
    return refusal('limit_exceeded', `budget above the per-campaign cap of ${capVnd} VND`, 'per_campaign_cap');
  return null;
};

const mediaProblem = (
  { sku, assetId }: IMediaChoice,
  kind: 'image' | 'video',
  { knownSkus, assets }: IMarketingState,
): IWriteRefusal | null => {
  if (sku !== null && !knownSkus.has(sku)) return refusal('not_found', `unknown SKU ${sku}`);
  if (assetId === null) return null;
  const asset = assets.find(({ id }) => id === assetId);
  if (!asset) return refusal('not_found', `no marketing asset ${assetId}`);
  if (asset.kind === kind) return null;
  const reason = kind === 'video' ? 'video_required' : 'asset_kind';
  return refusal('limit_exceeded', `asset ${assetId} is a ${asset.kind}, not a ${kind}`, reason);
};

const postProblem = (post: IPostRequest, state: IMarketingState): IWriteRefusal | null => {
  const { posts, campaigns, now } = state;
  if (posts.some(({ ref }) => ref === post.ref)) return refusal('overlap', `post ${post.ref} exists`, 'ref_taken');
  if (post.campaignRef !== null && !campaigns.some(({ ref }) => ref === post.campaignRef))
    return refusal('not_found', `no campaign ${post.campaignRef}`);
  const wrongMedia = mediaProblem(post, 'image', state);
  if (wrongMedia) return wrongMedia;

  const at = publishTime(post.scheduledAt, now);
  if (at.getTime() > now.getTime() + MAX_SCHEDULE_MS)
    return refusal('limit_exceeded', 'a post is scheduled at most 30 days ahead', 'schedule');
  if (posts.filter((other) => businessDay(other.at) === businessDay(at)).length >= POSTS_PER_DAY)
    return refusal('limit_exceeded', `already ${POSTS_PER_DAY} posts that day`, 'frequency');
  if (posts.some((other) => Math.abs(other.at.getTime() - at.getTime()) < POST_SPACING_MS))
    return refusal('limit_exceeded', 'posts are at least 4 hours apart', 'frequency');
  return null;
};

/** What the ads of a campaign may still cost together. */
const campaignRoomVnd = (campaign: ICampaignFacts, { ads, settings }: IMarketingState, excludedRef?: string): number =>
  Math.min(campaign.budgetVnd, settings.perCampaignCapVnd) -
  ads
    .filter(
      ({ campaignRef, status, ref }) => campaignRef === campaign.ref && status !== 'reverted' && ref !== excludedRef,
    )
    .reduce((total, { totalBudgetVnd }) => total + totalBudgetVnd, 0);

const dailyCapProblem = (dailyVnd: number, { settings: { perDayCapVnd } }: IMarketingState) =>
  dailyVnd > perDayCapVnd
    ? refusal('limit_exceeded', `daily budget above the per-day cap of ${perDayCapVnd} VND`, 'per_day_cap')
    : null;
const campaignCapProblem = () =>
  refusal('limit_exceeded', "the campaign's ads would exceed its budget or the per-campaign cap", 'per_campaign_cap');
const monthlyCapProblem = (neededVnd: number, { budget }: IMarketingState) => {
  const leftVnd = remainingVnd(budget);
  return neededVnd > leftVnd
    ? refusal('budget_exceeded', `${leftVnd} VND left in this month's ad budget`, 'monthly_cap')
    : null;
};

const adProblem = (ad: IAdRequest, state: IMarketingState): IWriteRefusal | null => {
  if (state.ads.some(({ ref }) => ref === ad.ref)) return refusal('overlap', `ad ${ad.ref} exists`, 'ref_taken');
  const campaign = state.campaigns.find(({ ref }) => ref === ad.campaignRef);
  if (!campaign || !(campaign.status === 'draft' || campaign.status === 'active'))
    return refusal('not_found', `no open campaign ${ad.campaignRef}`);
  const problem =
    mediaProblem(ad, ad.platform === 'tiktok' ? 'video' : 'image', state) ?? dailyCapProblem(ad.dailyBudgetVnd, state);
  if (problem) return problem;
  const totalVnd = ad.dailyBudgetVnd * ad.days;
  if (totalVnd > campaignRoomVnd(campaign, state)) return campaignCapProblem();
  return monthlyCapProblem(totalVnd, state);
};

const raiseProblem = (ad: AdFacts, dailyVnd: number, state: IMarketingState): IWriteRefusal | null => {
  const overDaily = dailyCapProblem(dailyVnd, state);
  if (overDaily) return overDaily;
  const neededVnd = extraVnd(ad, dailyVnd, state.now);
  const campaign = state.campaigns.find(({ ref }) => ref === ad.campaignRef);
  if (campaign && ad.totalBudgetVnd + neededVnd > campaignRoomVnd(campaign, state, ad.ref)) return campaignCapProblem();
  return monthlyCapProblem(neededVnd, state);
};

const limitProblem = (write: AgentWrite, ad: AdFacts | undefined, state: IMarketingState): IWriteRefusal | null => {
  if (write.kind === 'create_campaign') return campaignProblem(write.campaign, state);
  if (write.kind === 'create_post') return postProblem(write.post, state);
  if (write.kind === 'create_ad') return adProblem(write.ad, state);
  if (!ad || isProtective(write, ad)) return null;
  if (isAdClosed(ad, state.now)) return refusal('limit_exceeded', `ad ${ad.ref} has ended`, 'ad_closed');
  return write.kind === 'change_budget' ? raiseProblem(ad, write.dailyBudgetVnd, state) : null;
};

/**
 * Whether the agent may do this now. `isGranted`: a person approved exactly this write. The kill switch and the
 * approval come first, then what the write names, then the limits, which hold for approved writes too.
 */
export const decideWrite = (write: AgentWrite, state: IMarketingState, isGranted: boolean): WriteDecision => {
  const ad = 'adRef' in write ? state.ads.find(({ ref }) => ref === write.adRef) : undefined;
  if ('adRef' in write && !ad) return { isAllowed: false, refusal: refusal('not_found', `no ad ${write.adRef}`) };
  const capabilities = capabilitiesOf(write, ad);
  let approval: WriteApproval = 'protective';
  if (!isProtective(write, ad)) {
    if (!state.settings.isAgentEnabled)
      return {
        isAllowed: false,
        refusal: refusal('agent_disabled', 'the owner switched the agent off (growth.enabled)'),
      };
    const unapproved = isGranted ? null : missingApproval(write, ad, capabilities, state);
    if (unapproved) return { isAllowed: false, refusal: unapproved };
    approval = isGranted ? 'grant' : 'auto_low';
  }
  const problem = limitProblem(write, ad, state);
  return problem ? { isAllowed: false, refusal: problem } : { isAllowed: true, approval, capabilities };
};
