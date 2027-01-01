import type { operations } from '@mu/api-client';
import type { StatusKey } from '@mu/ui';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type JsonOf<TName extends keyof operations> = operations[TName] extends {
  responses: { 200: { content: { 'application/json': infer TBody } } };
}
  ? TBody
  : never;

export type HoldRow = JsonOf<'AdminReservationController_list_v1'>[number];
export type Hold = JsonOf<'AdminReservationController_get_v1'>;
export type HoldStatus = Hold['status'];
export type HoldMoney = NonNullable<Hold['money']>;

/** Holds of the shop before today's terms are only read. */
export const LEGACY_RULES = 'legacy';

export const holdPath = (id: number): string => `/reservations/${id}`;

export const HOLD_STATUSES: Readonly<Record<HoldStatus, { readonly label: string; readonly look: StatusKey }>> = {
  awaiting_payment: { label: 'Chờ xác nhận tiền', look: 'warning' },
  holding: { label: 'Đang giữ', look: 'info' },
  fully_paid: { label: 'Đã thanh toán đủ (quy tắc cũ)', look: 'paid' },
  PAID_IN_FULL: { label: 'Đã thanh toán đủ', look: 'paid' },
  delivery_requested: { label: 'Khách muốn nhận hàng', look: 'warning' },
  fulfilling: { label: 'Đang thực hiện đơn', look: 'info' },
  completed: { label: 'Hoàn tất', look: 'paid' },
  expired: { label: 'Hết hạn, chờ xử lý', look: 'danger' },
  cancelled: { label: 'Đã hủy', look: 'cancelled' },
  cancel_requested: { label: 'Khách xin hủy', look: 'warning' },
};

export const PAYMENT_LABELS: Readonly<Record<HoldMoney['payments'][number]['kind'], string>> = {
  receipt: 'Đã nhận tiền',
  unallocated_receipt: 'Tiền vào chưa khớp, cần đối soát',
  reversal: 'Ngân hàng lấy lại tiền',
  refund: 'Đã hoàn cho khách',
  refund_request: 'Yêu cầu hoàn tiền',
  refund_approved: 'Đã duyệt hoàn tiền',
  forfeit: 'Tiền cọc cửa hàng giữ lại',
};

/** What happened to a hold, in the words of the shop; an action it does not know is shown as it is. */
export const EVENT_LABELS: Readonly<Record<string, string>> = {
  requested: 'Tạo yêu cầu giữ hàng',
  evidence_submitted: 'Khách gửi chứng từ thanh toán',
  unallocated_payment: 'Tiền vào cần đối soát',
  payment_confirmed: 'Xác nhận đã nhận tiền',
  delivery_requested: 'Khách yêu cầu nhận hàng',
  delivery_request_cancelled: 'Khách hủy yêu cầu nhận hàng',
  fulfillment_confirmed: 'Xác nhận xuất hàng, tạo đơn',
  extended: 'Gia hạn',
  deadline_reminder: 'Nhắc khách sắp hết hạn',
  cancel_requested: 'Khách xin hủy',
  cancelled: 'Hủy giữ hàng',
  customer_dispute: 'Khách yêu cầu kiểm tra',
  dispute: 'Đánh dấu tranh chấp',
  resolve_dispute: 'Ghi quyết định xử lý tranh chấp',
  reverse_payment: 'Ngân hàng lấy lại tiền',
  hold_expired: 'Hết hạn giữ hàng',
  completed: 'Hoàn tất',
  order_cancelled: 'Đơn hàng đã hủy',
  refund_provider_confirmed: 'Đã hoàn tiền',
};

/** Nothing of the deposit moved to an order, and the hold was not given up. */
export const isOpen = ({ status }: Pick<Hold, 'status'>): boolean =>
  status !== 'fulfilling' && status !== 'completed' && status !== 'cancelled';

/** Only a hold that runs and is not paid in full gets more days. */
export const isExtendable = ({ status, startedAt, remainingVnd, ruleVersion }: Hold): boolean =>
  ruleVersion !== LEGACY_RULES &&
  (status === 'holding' || status === 'delivery_requested') &&
  startedAt !== null &&
  remainingVnd > 0;

/** Money still counts for it; the server refuses more than what is left. */
export const isPayable = ({ status, remainingVnd, ruleVersion }: Hold): boolean =>
  ruleVersion !== LEGACY_RULES &&
  remainingVnd > 0 &&
  (status === 'awaiting_payment' || status === 'holding' || status === 'delivery_requested');

/** What can still be asked back; refunds that are on their way are taken off. */
export const refundableVndOf = ({ unresolvedDepositVnd, refunds }: HoldMoney): number =>
  refunds
    .filter(({ status }) => status === 'requested' || status === 'approved')
    .reduce((leftVnd, { amountVnd }) => Math.max(0, leftVnd - amountVnd), unresolvedDepositVnd);

/** Money that fits nothing can go back while the hold runs on. */
export const holdsStrayMoney = ({ needsReconciliation, isDisputed }: Hold): boolean =>
  needsReconciliation && !isDisputed;

export const isEnded = ({ status }: Pick<Hold, 'status'>): boolean => status === 'cancelled' || status === 'expired';

export const loadHold = async (reservationId: number): Promise<Hold> =>
  bodyOf(await shopApi.GET('/api/v1/admin/reservations/{reservationId}', { params: { path: { reservationId } } }));
