import type { operations } from '@mu/api-client';
import type { MemberTierName, VoucherRefusal } from '@mu/domain';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { FIGURES_PX, rowsInWindow } from '../../../lib/utils/list-size';

const TIER_LABELS: Readonly<Record<MemberTierName, string>> = {
  MEMBER: 'Thành viên',
  BRONZE: 'Đồng',
  SILVER: 'Bạc',
  GOLD: 'Vàng',
  PLATINUM: 'Bạch kim',
  EMERALD: 'Lục bảo',
  DIAMOND: 'Kim cương',
};
export const tierText = (tier: string): string => TIER_LABELS[tier as MemberTierName];

const REFUSAL_LABELS: Readonly<Record<VoucherRefusal, string>> = {
  SKU_INELIGIBLE: 'Không thuộc phạm vi của mã',
  MISSING_DATA: 'Thiếu giá hoặc giá vốn',
  MINIMUM_ORDER: 'Chưa đạt giá trị tối thiểu',
  CART_TYPE: 'Sai loại giỏ hàng',
  NO_STANDARD_PROFIT: 'Không có lợi nhuận chuẩn',
  INSUFFICIENT_PROFIT_80: 'Không giữ đủ phần lợi nhuận chuẩn',
  INSUFFICIENT_PROFIT_75: 'Cộng ưu đãi hạng thì không giữ đủ phần lợi nhuận chuẩn',
  MIN_ABSOLUTE_PROFIT: 'Lãi dưới mức tối thiểu của một đơn',
  MIN_MARGIN: 'Biên lãi dưới mức tối thiểu',
};
export const refusalText = (reason: string): string => REFUSAL_LABELS[reason as VoucherRefusal];

type PriceList = operations['PricingController_list_v1'];
export type PricePage = PriceList['responses'][200]['content']['application/json'];
export type ProductPrices = PricePage['items'][number];
export type CostRecord = ProductPrices['costs'][number];
type Filter = NonNullable<NonNullable<PriceList['parameters']['query']>['filter']>;

export const FILTER_LABELS: Readonly<Record<Filter, string>> = {
  pending: 'Giá vốn chờ duyệt',
  sellingPriceUnapproved: 'Giá S chờ duyệt',
  mismatched: 'Giá web lệch S',
  soldAtSellingPrice: 'Đang bán theo S',
};
export const FILTERS = Object.keys(FILTER_LABELS) as Filter[];

export interface IPriceQuery {
  readonly page: number;
  readonly q: string;
  readonly filter: Filter | undefined;
}

export const readPriceQuery = (search: URLSearchParams): IPriceQuery => ({
  page: Math.max(1, Math.trunc(Number(search.get('page'))) || 1),
  q: search.get('q')?.trim() ?? '',
  filter: FILTERS.find((filter) => filter === search.get('filter')),
});

export const priceSearch = ({ page, q, filter }: IPriceQuery): Record<string, string> => ({
  ...(q && { q }),
  ...(filter && { filter }),
  ...(page > 1 && { page: String(page) }),
});

export const loadPrices = async ({ page, q, filter }: IPriceQuery): Promise<PricePage> => {
  const query = { page, perPage: rowsInWindow(FIGURES_PX), ...(q && { q }), ...(filter && { filter }) };
  return bodyOf(await shopApi.GET('/api/v1/admin/pricing/products', { params: { query } }));
};

export const COST_LABELS = {
  buyInVnd: 'Giá nhập hoặc giá thu',
  repairVnd: 'Sửa chữa',
  packagingVnd: 'Đóng gói',
  handlingVnd: 'Xử lý',
  shippingSubsidyVnd: 'Phí giao cửa hàng chịu',
  fixedFeeVnd: 'Phí cố định',
  expectedReturnVnd: 'Chi phí đổi trả dự kiến',
} as const satisfies Partial<Record<keyof CostRecord, string>>;
export type CostKey = keyof typeof COST_LABELS;
export const COST_KEYS = Object.keys(COST_LABELS) as CostKey[];
