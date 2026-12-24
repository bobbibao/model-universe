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
export type SaleRefunds = JsonOf<'SaleRefundController_list_v1'>;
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
  no_customer: 'Khoản này không gắn với tài khoản khách hàng nào.',
  nothing_owed: 'Không còn khoản nào phải hoàn.',
  cancellation_fee: 'Đơn này có phí hủy nên không hoàn tự động được.',
  existing_refund: 'Đã có yêu cầu hoàn cho khoản này.',
};

/** The cancelled order or ended hold whose money goes back. */
export interface IRefundRecord {
  readonly kind: 'order' | 'hold';
  readonly id: number;
}
type RequestKey = Readonly<{ 'idempotency-key': string }>;
type RefundRequest = NonNullable<
  operations['AdminRefundController_request_v1']['requestBody']
>['content']['application/json'];

const ofOrder = ({ id }: IRefundRecord) => ({ path: { orderId: id } });
const ofHold = ({ id }: IRefundRecord) => ({ path: { reservationId: id } });

export const loadRefundPreview = async (record: IRefundRecord): Promise<RefundPreview> =>
  bodyOf(
    record.kind === 'order'
      ? await shopApi.GET('/api/v1/admin/orders/{orderId}/refund-to-source', { params: ofOrder(record) })
      : await shopApi.GET('/api/v1/admin/reservations/{reservationId}/refund-to-source', { params: ofHold(record) }),
  );

export const refundToSource = async (record: IRefundRecord, headers: RequestKey): Promise<Refund> =>
  bodyOf(
    record.kind === 'order'
      ? await shopApi.POST('/api/v1/admin/orders/{orderId}/refund-to-source', { params: ofOrder(record), headers })
      : await shopApi.POST('/api/v1/admin/reservations/{reservationId}/refund-to-source', {
          params: ofHold(record),
          headers,
        }),
  );

/** To an account the customer named. */
export const requestRefund = async (record: IRefundRecord, body: RefundRequest, header: RequestKey): Promise<void> => {
  const { kind, id } = record;
  if (kind === 'order') {
    const params = { path: { orderId: id }, header };
    bodyOf(await shopApi.POST('/api/v1/admin/orders/{orderId}/refunds', { params, body }));
  } else {
    const params = { path: { reservationId: id }, header };
    bodyOf(await shopApi.POST('/api/v1/admin/reservations/{reservationId}/refunds', { params, body }));
  }
};

export const loadSaleRefunds = async (orderId: number): Promise<SaleRefunds> =>
  bodyOf(await shopApi.GET('/api/v1/admin/orders/{orderId}/sale-refunds', { params: { path: { orderId } } }));
