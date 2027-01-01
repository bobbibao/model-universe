import { transferMemo } from '@mu/domain';
import type { PaymentProblemDetectedPayload } from '#events/payments.events.js';
import type { IOrder, IOrderDelivery } from '../../../../../sales/orders/index.js';
import { slotText } from '../meetings/meeting-messages.js';
import { renderNotice } from '../notice-email.js';
import { vndText } from '#common/domain/vnd-text.js';
import type { IAlert, ICustomerNotice } from '../../notices/notices.service.js';
import { addressText, codeOf, openOrder, reportHoursOf } from '../orders/order-messages.js';

const productsOf = ({ lines }: IOrder) =>
  lines.map(({ productName, quantity }) => `${productName} × ${quantity}`).join(', ');
const leftOf = ({ totalVnd, prepaidVnd }: IOrder) => Math.max(0, totalVnd - prepaidVnd);

/** The day and hours the customer wished for: `2026-12-30 (09h–12h)`. */
const wishedTime = ({ meeting }: IOrderDelivery): string => {
  const wish = meeting?.requested;
  if (typeof wish !== 'object' || wish === null || !('date' in wish) || !('slot' in wish)) return '';
  return `${String(wish.date)} (${slotText(String(wish.slot))})`;
};

export const depositAlert = (order: IOrder, delivery: IOrderDelivery): IAlert => {
  const isMeeting = order.fulfillmentMethod === 'DIRECT_MEETING';
  const facts = [
    `Mã đơn: ${transferMemo(order.id)}`,
    `Khách hàng: ${order.recipientName}`,
    `Số điện thoại: ${order.phone}`,
    `Sản phẩm: ${productsOf(order)}`,
    `Giá trị đơn: ${vndText(order.totalVnd)}`,
    `Đã thanh toán: ${vndText(order.prepaidVnd)}`,
  ];
  return {
    kind: isMeeting ? 'meeting_order_deposited' : 'cod_order_deposited',
    orderId: order.id,
    dedupeKey: `order:${order.id}:deposited`,
    title: isMeeting ? 'Đơn giao dịch trực tiếp mới' : 'Đơn ship COD mới',
    lines: isMeeting
      ? [
          ...facts,
          `Còn lại: ${vndText(leftOf(order))}`,
          `Địa điểm GDTT đề xuất: ${addressText(delivery)}`,
          `Thời gian mong muốn: ${wishedTime(delivery)}`,
          'Trạng thái: Chờ xác nhận lịch giao dịch.',
        ]
      : [
          ...facts,
          `COD sản phẩm dự kiến: ${vndText(leftOf(order))}`,
          `Địa chỉ nhận: ${addressText(delivery)}`,
          'Trạng thái: Chờ tạo vận đơn.',
        ],
  };
};

export const depositNotice = (order: IOrder, delivery: IOrderDelivery, shopUrl: string): ICustomerNotice => {
  const code = codeOf(order);
  const isMeeting = order.fulfillmentMethod === 'DIRECT_MEETING';
  const subject = isMeeting ? `Đã xác nhận cọc đơn GDTT ${code}` : `Xác nhận đơn hàng ${code}`;
  const left = vndText(leftOf(order));
  const html = renderNotice(
    {
      badge: isMeeting ? 'Đơn hàng GDTT' : 'Đơn hàng mới',
      title: subject,
      ...(!isMeeting && { subtitle: 'Shop đã nhận khoản thanh toán trước của bạn.' }),
      message: [
        isMeeting
          ? `Xin chào ${order.recipientName}, đơn hàng giao dịch trực tiếp tại showroom của bạn đã được ghi nhận. Shop sẽ chuẩn bị mô hình và xác nhận lịch hẹn giao dịch với bạn.`
          : `Xin chào ${order.recipientName}, đơn hàng của bạn đang được chuẩn bị để đóng gói và bàn giao đơn vị vận chuyển. Mã vận đơn sẽ được gửi đến bạn ngay khi xuất kho.`,
      ],
      reportHours: reportHoursOf(order),
      details: [
        { label: 'Mã đơn hàng', value: code, isHighlighted: true },
        { label: 'Sản phẩm', value: productsOf(order) },
        { label: 'Tổng giá trị', value: vndText(order.totalVnd) },
        { label: 'Đã thanh toán trước', value: vndText(order.prepaidVnd) },
        { label: isMeeting ? 'Số tiền còn lại' : 'Thu hộ COD còn lại', value: left, isHighlighted: true },
        ...(isMeeting
          ? [
              { label: 'Địa điểm GDTT', value: addressText(delivery) },
              { label: 'Thời gian mong muốn', value: wishedTime(delivery) },
            ]
          : []),
      ],
      action: openOrder(shopUrl),
      ...(isMeeting && {
        note: 'Bạn vui lòng chỉ đến showroom sau khi lịch hẹn đã được nhân viên Model Universe xác nhận.',
      }),
    },
    shopUrl,
  );
  return {
    customerUserId: order.customerUserId,
    kind: isMeeting ? 'order_meeting_deposit' : 'order_cod_deposit',
    entityId: order.id,
    dedupeKey: `order:${order.id}:deposit-customer`,
    details: {
      orderCode: transferMemo(order.id),
      confirmedPaidVnd: order.prepaidVnd,
      remainingVnd: leftOf(order),
      meetingAddress: isMeeting ? addressText(delivery) : null,
    },
    email: { subject, html, mailbox: 'orders' },
  };
};

const REASONS: Readonly<Record<string, string>> = {
  ALREADY_PAID: 'khoản này đã được thanh toán trước đó',
  PAYMENT_REFERENCE_REUSED: 'mã giao dịch đã được ghi nhận cho khoản khác',
  PREPAYMENT_AMOUNT: 'số tiền không khớp khoản cần thanh toán',
  WAYBILL_EXISTS: 'đơn đã có vận đơn',
  PRICE_CHANGED: 'giá đã đổi trong lúc khách trả tiền',
  OUT_OF_STOCK: 'hàng đã bán hết',
  COUPON_USED_UP: 'mã giảm giá đã hết lượt',
  COUPON_EXPIRED: 'mã giảm giá đã hết hạn',
};

const problemText = (payment: PaymentProblemDetectedPayload): string => {
  const { problem, transferredVnd, expectedVnd, unappliedVnd, externalReference, reason = '' } = payment;
  if (problem === 'underpaid') return `Khách chuyển ${vndText(transferredVnd)}, thiếu so với ${vndText(expectedVnd)}.`;
  if (problem === 'overpaid')
    return `Khách chuyển dư ${vndText(unappliedVnd)} so với số còn phải trả (đã ghi nhận ${vndText(transferredVnd - unappliedVnd)}). Cần hoàn phần dư cho khách.`;
  return `Không ghi nhận được ${vndText(unappliedVnd)} (mã ${externalReference}): ${REASONS[reason] ?? reason}.`;
};

export const paymentProblemAlert = (payment: PaymentProblemDetectedPayload): IAlert => {
  const { payable, externalReference } = payment;
  const { type, id } = payable;
  const about = {
    order: `Mã đơn: ${transferMemo(id)}`,
    checkout_session: `Phiên thanh toán: MUC${id}`,
    reservation: `Đơn giữ hàng: #${id}`,
  }[type];
  return {
    kind: 'payment_problem',
    orderId: type === 'order' ? id : null,
    dedupeKey: `${type}:${id}:payment-problem:${externalReference}`,
    title: 'Thanh toán online cần kiểm tra',
    lines: [about ?? `${type} #${id}`, problemText(payment), 'Kiểm tra và hoàn tiền nếu cần.'],
  };
};
