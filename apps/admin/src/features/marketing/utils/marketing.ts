import type { operations } from '@mu/api-client';
import type { IBadgeProps } from '@mu/ui';
import type { LoaderFunctionArgs } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { rowsInWindow } from '../../../lib/utils/list-size';

export type Scorecard =
  operations['AdminMarketingController_scorecard_v1']['responses'][200]['content']['application/json'];
type CampaignPage =
  operations['AdminMarketingController_campaigns_v1']['responses'][200]['content']['application/json'];
export type AgentCampaign = CampaignPage['items'][number];
export type AdPlatform = Scorecard['platforms'][number]['platform'];

export const PER_PAGE = 20;

export const pageQueryOf = (request: Request) => ({
  page: Math.max(1, Math.trunc(Number(new URL(request.url).searchParams.get('page'))) || 1),
  perPage: rowsInWindow(),
});

export const loadScorecard = async (): Promise<Scorecard> =>
  bodyOf(await shopApi.GET('/api/v1/admin/marketing/scorecard'));

export const loadAgentCampaigns = async ({ request }: LoaderFunctionArgs): Promise<CampaignPage> =>
  bodyOf(await shopApi.GET('/api/v1/admin/marketing/campaigns', { params: { query: pageQueryOf(request) } }));

export const AD_PLATFORMS: Readonly<Record<AdPlatform, string>> = {
  meta: 'Meta',
  google: 'Google Ads',
  tiktok: 'TikTok',
};

/** Of campaigns, ads, posts and drafts alike. */
export type MarketingStatus =
  | AgentCampaign['status']
  | AgentCampaign['ads'][number]['status']
  | AgentCampaign['posts'][number]['status']
  | 'submitted';

export const STATUSES: Readonly<
  Record<MarketingStatus, { readonly label: string; readonly tone: IBadgeProps['tone'] }>
> = {
  draft: { label: 'Bản nháp', tone: 'neutral' },
  submitted: { label: 'Đã gửi', tone: 'info' },
  creating: { label: 'Đang tạo', tone: 'info' },
  active: { label: 'Đang chạy', tone: 'success' },
  paused: { label: 'Tạm dừng', tone: 'warning' },
  ended: { label: 'Đã kết thúc', tone: 'neutral' },
  reverted: { label: 'Đã thu hồi', tone: 'neutral' },
  publishing: { label: 'Đang đăng', tone: 'info' },
  scheduled: { label: 'Đã hẹn giờ', tone: 'info' },
  published: { label: 'Đã đăng', tone: 'success' },
  unconfirmed: { label: 'Chưa rõ đã đăng hay chưa', tone: 'warning' },
  removed: { label: 'Đã gỡ', tone: 'neutral' },
  failed: { label: 'Lỗi', tone: 'danger' },
};
