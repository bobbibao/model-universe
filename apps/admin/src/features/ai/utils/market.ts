import type { operations } from '@mu/api-client';
import type { LoaderFunctionArgs } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import type { StaffRole } from '../../session/utils/session';
import { loadSettings, settingOf } from '../utils/agent-settings';

type AnswerOf<TName extends keyof operations> = operations[TName] extends {
  readonly responses: { readonly 200: { readonly content: { readonly 'application/json': infer TBody } } };
}
  ? TBody
  : never;
type BodyOf<TName extends keyof operations> = operations[TName] extends {
  readonly requestBody: { readonly content: { readonly 'application/json': infer TBody } };
}
  ? TBody
  : never;

export type Competitor = AnswerOf<'AdminCompetitorsController_list_v1'>[number];
export type CompetitorDraft = BodyOf<'AdminCompetitorsController_create_v1'>;
export type PricePage = AnswerOf<'AdminCompetitorPricesController_list_v1'>;
export type PriceDraft = BodyOf<'AdminCompetitorPricesController_add_v1'>;
export type CampaignPage = AnswerOf<'AdminCompetitorCampaignsController_list_v1'>;
export type CampaignDraft = BodyOf<'AdminCompetitorCampaignsController_add_v1'>;
export type MarketSource = AnswerOf<'AdminMarketController_listSources_v1'>[number];

export const MAX_LENGTHS = { name: 100, notes: 2_000, title: 255, address: 255 } as const;

export const marketEmptyText = (
  role: StaffRole,
  competitors: readonly Competitor[],
  message: string,
  instruction: string,
): string => {
  if (role !== 'ADMIN') return message;
  if (competitors.length === 0) return 'Hãy thêm đối thủ trước ở mục “Đối thủ”.';
  return `${message} ${instruction}`;
};

export const competitorOptions = (competitors: readonly Competitor[]) =>
  competitors.map(({ id, name }) => ({ value: String(id), label: name }));

/** `null` for a box that was left empty. */
export const textOrNull = (text: string): string | null => text.trim() || null;

export const isWebAddress = (text: string): boolean => /^https?:\/\/\S+$/i.test(text.trim());

const loadCompetitors = async (): Promise<Competitor[]> =>
  bodyOf(await shopApi.GET('/api/v1/admin/market/competitors'));

const loadTrends = async () => {
  const [settings, sources, events] = await Promise.all([
    loadSettings(),
    shopApi.GET('/api/v1/admin/market/sources'),
    shopApi.GET('/api/v1/admin/market/events'),
  ]);
  return {
    keywords: settingOf(settings.settings, 'market.trend_keywords'),
    sources: bodyOf(sources),
    events: bodyOf(events),
  };
};

export const fetchCompetitorPrices = async (page: number, perPage: number): Promise<PricePage> =>
  bodyOf(await shopApi.GET('/api/v1/admin/market/prices', { params: { query: { page, perPage } } }));

export const fetchCompetitorCampaigns = async (page: number, perPage: number): Promise<CampaignPage> =>
  bodyOf(await shopApi.GET('/api/v1/admin/market/campaigns', { params: { query: { page, perPage } } }));

/** Only what the open tab shows. */
export const loadMarket = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  switch (search.get('tab')) {
    case 'prices':
      return { tab: 'prices', competitors: await loadCompetitors() } as const;
    case 'campaigns':
      return { tab: 'campaigns', competitors: await loadCompetitors() } as const;
    case 'trends':
      return { tab: 'trends', ...(await loadTrends()) } as const;
    default:
      return { tab: 'competitors', competitors: await loadCompetitors() } as const;
  }
};

export const SOURCES: Readonly<Record<PricePage['items'][number]['source'], string>> = {
  manual: 'Nhập tay',
  csv: 'Tệp CSV',
  scraper: 'Website đối thủ',
  fixture: 'Dữ liệu mẫu',
};
