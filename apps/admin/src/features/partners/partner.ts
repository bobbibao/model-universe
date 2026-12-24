import type { operations } from '@mu/api-client';
import type { StatusKey } from '@mu/ui';
import { bodyOf } from '../../lib/api-answer';
import { shopApi } from '../../lib/shop-api';

type JsonOf<TName extends keyof operations> = operations[TName] extends {
  responses: { 200: { content: { 'application/json': infer TBody } } };
}
  ? TBody
  : never;

export type PartnerQueue = JsonOf<'AdminPartnerController_list_v1'>;
export type PartnerRow = PartnerQueue['rows'][number];
export type Partner = JsonOf<'AdminPartnerController_get_v1'>;
export type PartnerStatus = Partner['status'];

type ListingQueue = JsonOf<'AdminPartnerListingController_list_v1'>;
export type ListingRow = ListingQueue['rows'][number];
export type Listing = JsonOf<'AdminPartnerListingController_get_v1'>;
export type ListingStatus = Listing['status'];

export type ListingGuarantees = JsonOf<'AdminPartnerListingController_guarantee_v1'>;
export type Guarantee = ListingGuarantees['guarantees'][number];

export const PAGE_SIZE = 30;

export const partnerPath = (id: number): string => `/partners/${id}`;
export const listingPath = (id: number): string => `/partner-listings/${id}`;

export const PARTNER_STATUSES: Readonly<Record<PartnerStatus, { readonly label: string; readonly look: StatusKey }>> = {
  submitted: { label: 'Chờ duyệt', look: 'warning' },
  changes_requested: { label: 'Cần bổ sung', look: 'warning' },
  verified: { label: 'Đã xác minh', look: 'active' },
  restricted: { label: 'Bị hạn chế', look: 'warning' },
  suspended: { label: 'Tạm ngưng', look: 'danger' },
  rejected: { label: 'Từ chối', look: 'danger' },
  closed: { label: 'Đã đóng', look: 'cancelled' },
};

export const PARTNER_STATUS_KEYS = Object.keys(PARTNER_STATUSES) as PartnerStatus[];

export const PARTNER_EVENT_LABELS: Readonly<Record<string, string>> = {
  applied: 'Nộp hồ sơ đối tác',
  revised: 'Cập nhật lại hồ sơ',
  verify: 'Xác minh đối tác',
  verified: 'Xác minh đối tác',
  request_changes: 'Yêu cầu bổ sung hồ sơ',
  changes_requested: 'Yêu cầu bổ sung hồ sơ',
  reject: 'Từ chối hồ sơ',
  rejected: 'Từ chối hồ sơ',
  restrict: 'Hạn chế quyền bán',
  restricted: 'Hạn chế quyền bán',
  restore: 'Khôi phục quyền bán',
  restored: 'Khôi phục quyền bán',
  suspend: 'Tạm ngưng đối tác',
  suspended: 'Tạm ngưng đối tác',
  close: 'Đóng tài khoản đối tác',
  closed: 'Đóng tài khoản đối tác',
  request_close: 'Đối tác yêu cầu đóng tài khoản',
  request_bank_change: 'Đối tác yêu cầu đổi tài khoản nhận tiền',
  verify_bank_change: 'Xác minh tài khoản nhận tiền mới',
  reject_bank_change: 'Từ chối yêu cầu đổi tài khoản nhận tiền',
};

export const LISTING_STATUSES: Readonly<Record<ListingStatus, { readonly label: string; readonly look: StatusKey }>> = {
  draft: { label: 'Bản nháp', look: 'pending' },
  review: { label: 'Chờ duyệt', look: 'warning' },
  rejected: { label: 'Bị từ chối', look: 'danger' },
  approved: { label: 'Đã duyệt', look: 'info' },
  published: { label: 'Đang bán', look: 'active' },
  hidden: { label: 'Đã ẩn', look: 'cancelled' },
};

export const LISTING_EVENT_LABELS: Readonly<Record<string, string>> = {
  created: 'Tạo tin bán',
  edited: 'Chỉnh sửa tin bán',
  submit: 'Gửi duyệt tin bán',
  submitted: 'Gửi duyệt tin bán',
  approve: 'Duyệt tin bán',
  approved: 'Duyệt tin bán',
  reject: 'Từ chối tin bán',
  rejected: 'Từ chối tin bán',
  hide: 'Ẩn tin bán',
  hidden: 'Ẩn tin bán',
  published: 'Công bố mở bán',
  guarantee_accepted: 'Đối tác đồng ý điều khoản tiền đảm bảo',
  guarantee_cancelled: 'Hủy điều khoản tiền đảm bảo chưa chuyển tiền',
  guarantee_received: 'Đã nhận tiền đảm bảo',
  guarantee_refunded: 'Đã hoàn tiền đảm bảo',
};

export const CONDITION_LABELS: Readonly<Record<Listing['condition'], string>> = {
  new: 'Hàng mới (New)',
  preowned: 'Đã qua sử dụng (2hand)',
};

export const ASSEMBLY_LABELS: Readonly<Record<Listing['assemblyState'], string>> = {
  unassembled: 'Chưa ráp',
  partially_assembled: 'Ráp dở',
  assembled: 'Đã ráp',
  painted: 'Đã ráp, đã sơn',
};

export const TRANSFER_KIND_LABELS: Readonly<Record<Guarantee['transfers'][number]['kind'], string>> = {
  receipt: 'Đã nhận tiền đảm bảo',
  refund: 'Đã hoàn tiền đảm bảo',
};

export interface IPartnerQuery {
  readonly page: number;
  readonly q: string;
  readonly status: PartnerStatus | undefined;
}

const positivePage = (raw: string | null): number => {
  const parsed = raw !== null && /^\d{1,6}$/.test(raw) ? Number(raw) : 1;
  return Math.max(1, parsed);
};

const readPartnerQuery = (search: URLSearchParams): IPartnerQuery => ({
  page: positivePage(search.get('page')),
  q: search.get('q')?.trim() ?? '',
  status: PARTNER_STATUS_KEYS.find((key) => key === search.get('status')),
});

export const partnerSearch = ({ page, q, status }: IPartnerQuery): Record<string, string> => ({
  ...(q && { q }),
  ...(status && { status }),
  ...(page > 1 && { page: String(page) }),
});

export const loadPartners = async (requestUrl: string) => {
  const query = readPartnerQuery(new URL(requestUrl).searchParams);
  const offset = (query.page - 1) * PAGE_SIZE;
  // OpenAPI currently marks optional status/q as required; querySerializer omits unset filters cleanly.
  const queue = bodyOf(
    await shopApi.GET('/api/v1/admin/partners', {
      params: { query: { offset, status: query.status ?? 'submitted', q: query.q } },
      querySerializer: () => {
        const params = new URLSearchParams({ offset: String(offset) });
        if (query.status) params.set('status', query.status);
        if (query.q) params.set('q', query.q);
        return params.toString();
      },
    }),
  );
  return { query, queue };
};

export const loadPartner = async (partnerId: number): Promise<Partner> =>
  bodyOf(await shopApi.GET('/api/v1/admin/partners/{partnerId}', { params: { path: { partnerId } } }));

export const loadListings = async (requestUrl: string) => {
  const page = positivePage(new URL(requestUrl).searchParams.get('page'));
  const offset = (page - 1) * PAGE_SIZE;
  const queue = bodyOf(await shopApi.GET('/api/v1/admin/partner-listings', { params: { query: { offset } } }));
  return { page, queue };
};

export const loadListingDetail = async (listingId: number) => {
  const [listing, guarantee] = await Promise.all([
    shopApi.GET('/api/v1/admin/partner-listings/{listingId}', { params: { path: { listingId } } }),
    shopApi.GET('/api/v1/admin/partner-listings/{listingId}/guarantee', { params: { path: { listingId } } }),
  ]);
  return { listing: bodyOf(listing), guarantee: bodyOf(guarantee) };
};
