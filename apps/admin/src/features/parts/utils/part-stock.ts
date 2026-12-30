import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import type { PartMovement } from './part';

interface IHeader {
  readonly 'idempotency-key': string;
}
type Body<TOperation extends keyof operations> = operations[TOperation] extends {
  readonly requestBody: { readonly content: { readonly 'application/json': infer TBody } };
}
  ? TBody
  : never;
type ReceiveRequest = Body<'AdminPartStockController_receive_v1'>;
export type IssueRequest = Body<'AdminPartStockController_issue_v1'>;
export type CountRequest = Body<'AdminPartStockController_count_v1'>;

export const receivePart = async (partId: number, body: ReceiveRequest, header: IHeader) =>
  bodyOf(
    await shopApi.POST('/api/v1/admin/part-stock/{partId}/receipts', { params: { path: { partId }, header }, body }),
  );
export const issuePart = async (partId: number, body: IssueRequest, header: IHeader) =>
  bodyOf(
    await shopApi.POST('/api/v1/admin/part-stock/{partId}/issues', { params: { path: { partId }, header }, body }),
  );
export const countPart = async (partId: number, body: CountRequest, header: IHeader) =>
  bodyOf(await shopApi.POST('/api/v1/admin/part-stock/{partId}/count', { params: { path: { partId }, header }, body }));

export const ISSUE_REASONS: Readonly<Record<IssueRequest['reason'], string>> = {
  damaged: 'Hàng hỏng, lỗi',
  lost: 'Mất, thất lạc',
  display_or_gift: 'Trưng bày, tặng, dùng mẫu',
  other: 'Lý do khác',
};
export const COUNT_REASONS: Readonly<Record<CountRequest['reason'], string>> = {
  count: 'Kiểm kê thực tế',
  found: 'Tìm thấy hàng',
  lost: 'Mất, thất lạc',
  entry_error: 'Sửa số nhập sai trước đó',
  other: 'Lý do khác',
};

export const CAUSES: Readonly<Record<PartMovement['cause'], string>> = {
  checkout_session: 'Khách giữ hàng khi thanh toán',
  order: 'Đơn hàng',
  reservation: 'Giữ hàng',
  return_item: 'Khách trả hàng',
  stock_adjustment: 'Xuất tay hoặc kiểm kho',
  stock_import: 'Nhập kho',
  other: 'Khác',
};
