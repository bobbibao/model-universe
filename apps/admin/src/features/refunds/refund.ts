import type { operations } from '@mu/api-client';
import type { StatusKey } from '@mu/ui';
import { bodyOf } from '../../lib/api-answer';
import { shopApi } from '../../lib/shop-api';

type JsonOf<TName extends keyof operations> = operations[TName] extends {
  responses: { 200: { content: { 'application/json': infer TBody } } };
}
  ? TBody
  : never;

export type RefundPage = JsonOf<'AdminRefundController_list_v1'>;
export type Refund = RefundPage['refunds'][number];
export type RefundPreview = JsonOf<'AdminRefundController_previewToSource_v1'>;

export const REFUND_STATUSES: Readonly<Record<Refund['status'], { readonly label: string; readonly look: StatusKey }>> =
  {
    requested: { label: 'Chờ duyệt', look: 'warning' },
    approved: { label: 'Đã duyệt, chờ chuyển tiền', look: 'info' },
    reconciliation: { label: 'Đang đối soát', look: 'warning' },
    completed: { label: 'Đã hoàn tiền', look: 'refunded' },
    rejected: { label: 'Từ chối hoặc thất bại', look: 'danger' },
  };

/** Still waits for somebody. */
export const OPEN_REFUNDS: readonly Refund['status'][] = ['requested', 'approved', 'reconciliation'];

/** Why the money cannot go back to the account that paid. */
export const OBSTACLE_LABELS: Readonly<Record<NonNullable<RefundPreview['obstacle']>, string>> = {
  no_source: 'Khoản này không được trả qua payOS (chuyển khoản tay hoặc tiền mặt).',
  missing_account: 'payOS không cho biết đủ ngân hàng và số tài khoản của người chuyển.',
  several_accounts: 'Khoản này được trả từ nhiều tài khoản khác nhau.',
  paid_less_than_refund: 'Tài khoản đã trả ít hơn số tiền cần hoàn, vì có phần được trả bằng cách khác.',
  no_customer: 'Đơn này không gắn với tài khoản khách hàng nào.',
  nothing_owed: 'Không còn khoản nào phải hoàn.',
  cancellation_fee: 'Đơn này có phí hủy nên không hoàn tự động được.',
  existing_refund: 'Đã có yêu cầu hoàn cho đơn này.',
};

export const loadRefundPreview = async (orderId: number): Promise<RefundPreview> =>
  bodyOf(await shopApi.GET('/api/v1/admin/orders/{orderId}/refund-to-source', { params: { path: { orderId } } }));
