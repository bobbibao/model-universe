import type { operations } from '@mu/api-client';
import { discountedPriceVnd } from '@mu/domain';
import { formatDateTime, formatVnd, type StatusKey } from '@mu/ui';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type SaleList = operations['AdminSalesController_list_v1']['responses'][200]['content']['application/json'];
export type SaleCampaign = SaleList['campaigns'][number];
export type WeeklyRule = SaleList['weeklyRule'];
export type SaleCandidate =
  operations['AdminSalesController_listCandidates_v1']['responses'][200]['content']['application/json'][number];
export type NewSale = operations['AdminSalesController_start_v1']['requestBody']['content']['application/json'];

const SALES = '/api/v1/admin/sales';

export const loadSales = async () => {
  const [sales, candidates] = await Promise.all([
    shopApi.GET(SALES).then(bodyOf),
    shopApi.GET(`${SALES}/candidates`).then(bodyOf),
  ]);
  return { ...sales, candidates };
};

export const startSale = async (body: NewSale): Promise<void> => {
  bodyOf(await shopApi.POST(SALES, { body }));
};

export const saveWeeklyRule = async (body: WeeklyRule): Promise<void> => {
  bodyOf(await shopApi.PUT(`${SALES}/weekly-rule`, { body }));
};

export const cancelSale = async (campaignId: number): Promise<void> => {
  bodyOf(await shopApi.POST(`${SALES}/{campaignId}/cancel`, { params: { path: { campaignId } } }));
};

type SaleState = 'stopped' | 'ended' | 'upcoming' | 'running';
export const STATE_LABELS: Readonly<Record<SaleState, { readonly label: string; readonly look: StatusKey }>> = {
  running: { label: 'Đang chạy', look: 'active' },
  upcoming: { label: 'Đã lên lịch', look: 'info' },
  ended: { label: 'Đã kết thúc', look: 'paused' },
  stopped: { label: 'Đã dừng', look: 'paused' },
};

export const stateOf = ({ startsAt, endsAt, revokedAt }: SaleCampaign, now = Date.now()): SaleState => {
  if (revokedAt) return 'stopped';
  if (Date.parse(endsAt) <= now) return 'ended';
  return Date.parse(startsAt) > now ? 'upcoming' : 'running';
};

/** The address of the sale in the shop, which serves this site too. */
export const salePath = (id: number): string => `/vi/su-kien/${id}`;

/** What whoever writes the posts needs to know. */
export const briefOf = ({ id, title, description, startsAt, endsAt, products }: SaleCampaign, origin: string): string =>
  [
    title,
    ...(description ? [description] : []),
    `${formatDateTime(startsAt)} đến ${formatDateTime(endsAt)}`,
    ...products.map(
      ({ sku, percent, price }) => `${sku}: giảm ${percent}%, còn ${formatVnd(discountedPriceVnd(price, percent))}`,
    ),
    `${origin}${salePath(id)}`,
    'Mã thành viên áp dụng theo điều kiện. Số lượng theo tồn kho thực tế.',
  ].join('\n');
