import type { IAlert, ICustomerNotice } from '../../notices/notices.service.js';
import { type IDetailRow } from '../notice-email.js';
import { vndText } from '#common/domain/vnd-text.js';
import { timeText } from '../orders/order-messages.js';
import { serviceNotice } from '../service-notice.js';

interface IHoldRef {
  readonly reservationId: number;
  readonly customerUserId: number;
}
interface IHoldPayment extends IHoldRef {
  readonly productName: string;
  readonly amountVnd: number;
  readonly paidVnd: number;
  readonly totalVnd: number;
  readonly expiresAt: string | null;
  readonly externalReference: string;
}

const HOURS_PER_DAY = 24;
const page = { badge: 'Giữ hàng', path: '/vi/reservations', linkText: 'Xem đơn giữ hàng' };
const hold = ({ reservationId, customerUserId }: IHoldRef) => ({ customerUserId, entityId: reservationId });

export const holdChangedNotice = (change: IHoldRef & { readonly eventId: number }, shopUrl: string): ICustomerNotice =>
  serviceNotice(
    {
      ...page,
      ...hold(change),
      kind: 'reservation_update',
      dedupeKey: `email-event:reservation:${change.eventId}`,
      details: { eventId: change.eventId },
      title: `Cập nhật giữ hàng #${change.reservationId}`,
      message: [
        'Đơn giữ hàng của bạn vừa có cập nhật mới từ Model Universe. Vui lòng kiểm tra thông tin và thời hạn hoàn tất.',
      ],
    },
    shopUrl,
  );

export const holdPaidNotice = (payment: IHoldPayment, shopUrl: string): ICustomerNotice => {
  const { reservationId, productName, paidVnd, totalVnd, expiresAt } = payment;
  const remainingVnd = totalVnd - paidVnd;
  const rows: IDetailRow[] = [
    { label: 'Mô hình', value: productName },
    { label: 'Đã thanh toán', value: vndText(paidVnd) },
    { label: 'Còn phải trả', value: vndText(remainingVnd), isHighlighted: true },
    ...(expiresAt === null ? [] : [{ label: 'Hạn chót', value: timeText(new Date(expiresAt)) }]),
  ];
  return serviceNotice(
    {
      ...page,
      ...hold(payment),
      kind: 'reservation_confirmed',
      dedupeKey: `hold:${reservationId}:paid:${payment.externalReference}`,
      details: { productName, confirmedPaidVnd: paidVnd, remainingVnd, ...(expiresAt !== null && { expiresAt }) },
      title: `Shop đã nhận cọc và đang giữ mẫu cho bạn · #${reservationId}`,
      rows,
    },
    shopUrl,
  );
};

export const holdPaidAlert = ({ reservationId: id, ...payment }: IHoldPayment): IAlert => ({
  kind: 'reservation_placed',
  orderId: null,
  page: 'reservations',
  dedupeKey: `hold:${id}:paid:${payment.externalReference}`,
  title: `${payment.paidVnd === payment.totalVnd ? 'Khách trả đủ' : 'Khách cọc'} giữ hàng #${id} · ${vndText(payment.amountVnd)}`,
  lines: [
    `Mô hình: ${payment.productName}`,
    `Đã nhận: ${vndText(payment.paidVnd)} / ${vndText(payment.totalVnd)}`,
    payment.expiresAt === null ? '' : `Giữ đến: ${timeText(new Date(payment.expiresAt))}`,
  ],
});

export const holdUnallocatedAlert = (money: {
  readonly reservationId: number;
  readonly amountVnd: number;
  readonly externalReference: string;
}): IAlert => ({
  kind: 'payment_problem',
  orderId: null,
  page: 'reservations',
  dedupeKey: `hold:${money.reservationId}:unallocated:${money.externalReference}`,
  title: `Cọc giữ hàng #${money.reservationId} cần đối soát`,
  lines: [`${vndText(money.amountVnd)} đã nhận nhưng chưa phân bổ. Không tự kích hoạt giữ hàng.`],
});

export const holdDeadlineNotice = (
  near: IHoldRef & { readonly days: number; readonly expiresAt: string; readonly remainingVnd: number },
  shopUrl: string,
): ICustomerNotice => {
  const { reservationId, days, expiresAt, remainingVnd } = near;
  return serviceNotice(
    {
      ...page,
      ...hold(near),
      kind: 'reservation_deadline',
      dedupeKey: `hold:${reservationId}:deadline:${expiresAt}:${days}`,
      details: { hours: days * HOURS_PER_DAY, expiresAt, remainingVnd },
      title: `Sắp đến hạn nhận mô hình đang giữ #${reservationId}`,
      message: [
        'Suất giữ hàng mô hình của bạn sắp kết thúc thời hạn bảo lưu cọc. Vui lòng hoàn tất thanh toán phần còn lại để showroom tiến hành bàn giao hoặc giao hàng cho bạn.',
      ],
      rows: [
        { label: 'Thời gian còn lại', value: `${days} ngày`, isHighlighted: true },
        { label: 'Hạn chót', value: timeText(new Date(expiresAt)) },
        { label: 'Còn phải trả', value: vndText(remainingVnd), isHighlighted: true },
      ],
    },
    shopUrl,
  );
};
