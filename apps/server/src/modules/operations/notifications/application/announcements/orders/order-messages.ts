import { SHOP_CONTACT, transferMemo } from '@mu/domain';
import type { IOrder, IOrderDelivery } from '../../../../../sales/orders/index.js';
import { type IDetailRow, renderNotice } from '../notice-email.js';
import { vndText } from '#common/domain/vnd-text.js';
import type { IAlert, ICustomerNotice } from '../../notices/notices.service.js';

export const HOTLINE = SHOP_CONTACT.localPhone;
const ALERT_PRODUCTS = 3;
const CANCEL_REASONS: Readonly<Record<string, string>> = {
  changed_mind: 'Đổi ý, không muốn mua nữa',
  wrong_address: 'Muốn đổi địa chỉ hoặc thông tin nhận hàng',
  wrong_item: 'Đặt nhầm sản phẩm hoặc số lượng',
  found_better_price: 'Tìm được giá tốt hơn',
  delivery_too_slow: 'Thời gian giao hàng quá lâu',
  duplicate_order: 'Đặt trùng đơn',
  other: 'Lý do khác',
};

export const codeOf = ({ id }: IOrder) => `#${transferMemo(id)}`;
export const openOrder = (shopUrl: string) => ({
  text: 'Xem đơn hàng',
  url: `${shopUrl}/vi/user-profile?section=orders`,
});
export const timeText = (at: Date) =>
  at.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

/** Each part once: the address of a pickup already holds the ward and the city of the showroom. */
export const addressText = ({ address, ward, district, city }: IOrderDelivery): string => {
  const parts: string[] = [];
  for (const part of [address, ward, district, city].map((text) => text?.trim() ?? ''))
    if (part && !parts.some((kept) => kept.toLowerCase().includes(part.toLowerCase()))) parts.push(part);
  return parts.join(', ') || 'Nhận trực tiếp tại showroom';
};

/** For how long a parcel can be reported; nothing is opened later when the customer collects the goods. */
export const reportHoursOf = ({ fulfillmentMethod, returnWindowHours }: IOrder): number | undefined =>
  fulfillmentMethod === 'DIRECT_MEETING' ? undefined : returnWindowHours;

const paidText = (paidVnd: number, leftVnd: number): string => {
  if (paidVnd > 0 && leftVnd === 0)
    return `Đã thanh toán đủ ${vndText(paidVnd)}. Bạn không cần trả thêm khi nhận hàng.`;
  if (paidVnd > 0) return `Đã nhận cọc ${vndText(paidVnd)}. Còn lại ${vndText(leftVnd)} thanh toán khi nhận hàng.`;
  return `Thanh toán ${vndText(leftVnd)} khi nhận hàng.`;
};

const moneyRows = (order: IOrder, paidVnd: number, leftVnd: number): IDetailRow[] => [
  ...order.lines.map(({ productName, quantity, unitPriceVnd }) => ({
    label: `${quantity} × ${productName}`,
    value: vndText(quantity * unitPriceVnd),
  })),
  ...order.gifts.map(({ name, quantity }) => ({ label: `${quantity} × ${name}`, value: 'Quà tặng' })),
  { label: 'Tạm tính', value: vndText(order.subtotalVnd) },
  ...(order.discountVnd ? [{ label: 'Giảm giá', value: `−${vndText(order.discountVnd)}` }] : []),
  ...(order.shippingFeeVnd ? [{ label: 'Phí giao hàng', value: vndText(order.shippingFeeVnd) }] : []),
  ...(order.shippingDiscountVnd ? [{ label: 'Ưu đãi phí giao', value: `−${vndText(order.shippingDiscountVnd)}` }] : []),
  { label: 'Tổng cộng', value: vndText(order.totalVnd), isHighlighted: true },
  ...(paidVnd ? [{ label: 'Đã thanh toán', value: vndText(paidVnd) }] : []),
  ...(paidVnd ? [{ label: 'Còn lại', value: vndText(leftVnd) }] : []),
];

export const orderPlacedNotice = (order: IOrder, delivery: IOrderDelivery, shopUrl: string): ICustomerNotice => {
  const code = codeOf(order);
  const paidVnd = Math.min(order.prepaidVnd, order.totalVnd);
  const leftVnd = order.totalVnd - paidVnd;
  const way = order.fulfillmentMethod === 'DIRECT_MEETING' ? 'Nhận trực tiếp tại showroom' : 'Giao hàng tận nơi';
  const subject = `Xác nhận đơn hàng ${code} thành công`;
  const html = renderNotice(
    {
      subject,
      badge: 'Đơn hàng mới',
      title: 'Đặt hàng thành công',
      subtitle: `Đơn hàng ${code} đã được ghi nhận.`,
      message: [
        `Xin chào ${order.recipientName}, cảm ơn bạn đã đặt hàng tại Model Universe. Shop đang chuẩn bị đơn của bạn.`,
        paidText(paidVnd, leftVnd),
      ],
      details: [
        { label: 'Mã đơn hàng', value: code, isHighlighted: true },
        { label: 'Thời gian đặt', value: timeText(order.createdAt) },
        { label: 'Hình thức nhận', value: way },
        { label: 'Địa chỉ', value: addressText(delivery) },
        ...moneyRows(order, paidVnd, leftVnd),
      ],
      action: openOrder(shopUrl),
      note: 'Theo dõi tiến độ chuẩn bị và mã vận đơn tại mục Đơn mua trong tài khoản của bạn.',
    },
    shopUrl,
  );
  return {
    customerUserId: order.customerUserId,
    kind: 'order_confirmed',
    entityId: order.id,
    dedupeKey: `order:${order.id}:placed`,
    details: { orderCode: transferMemo(order.id), total: order.totalVnd },
    email: { subject, html, mailbox: 'orders' },
  };
};

/** Who, how much, how it is paid and delivered, and what staff do next. */
export const orderPlacedAlert = (order: IOrder): IAlert => {
  const { prepaidVnd, upfrontDueVnd, totalVnd, lines, gifts } = order;
  const isWaiting = prepaidVnd < upfrontDueVnd;
  const payment = () => {
    if (isWaiting) return `Chờ khách chuyển khoản ${vndText(upfrontDueVnd)}`;
    if (prepaidVnd >= totalVnd) return 'Đã thanh toán đủ';
    return prepaidVnd > 0
      ? `Đã cọc ${vndText(prepaidVnd)}, thu COD ${vndText(totalVnd - prepaidVnd)}`
      : `COD ${vndText(totalVnd)}`;
  };
  const count = lines.reduce((sum, { quantity }) => sum + quantity, 0);
  const names = lines.slice(0, ALERT_PRODUCTS).map(({ productName }) => productName);
  return {
    kind: 'order_placed',
    orderId: order.id,
    dedupeKey: `order:${order.id}:placed-alert`,
    title: `Đơn mới ${codeOf(order)} · ${vndText(totalVnd)}`,
    lines: [
      `Khách: ${order.recipientName} · ${order.phone}`,
      `${count} mô hình: ${names.join(', ')}${lines.length > ALERT_PRODUCTS ? '…' : ''}`,
      ...(gifts.length > 0
        ? [`Quà tặng kèm: ${gifts.map(({ name, quantity }) => `${quantity} × ${name}`).join(', ')}`]
        : []),
      `Thanh toán: ${payment()}`,
      `Nhận hàng: ${order.fulfillmentMethod === 'DIRECT_MEETING' ? 'tại showroom' : 'giao tận nơi'}`,
      isWaiting ? 'Xác nhận đơn sau khi nhận đủ tiền.' : 'Việc tiếp theo: kiểm tra và xác nhận đơn.',
    ],
  };
};

/** `isToSource`: the shop knows the account that paid; otherwise the customer has to name one. */
export const orderCancelledNotice = (order: IOrder, isToSource: boolean, shopUrl: string): ICustomerNotice => {
  const code = codeOf(order);
  const { prepaidVnd, cancellationFeeVnd: feeVnd, cancellation } = order;
  const refundVnd = prepaidVnd - feeVnd;
  const isTimeout = cancellation?.reason === 'payment_timeout';
  const why = isTimeout ? 'Quá thời hạn thanh toán đơn hàng' : (cancellation?.note ?? 'Theo yêu cầu huỷ đơn');
  const refundText = isToSource
    ? `Khoản tiền hoàn trả ${vndText(refundVnd)} đang được đối soát và hoàn về tài khoản ngân hàng đã thanh toán.`
    : `Để nhận lại ${vndText(refundVnd)}, mở đơn hàng trong tài khoản và gửi Yêu cầu hoàn tiền kèm số tài khoản nhận tiền. Shop duyệt và chuyển khoản sau khi nhận yêu cầu.`;
  const html = renderNotice(
    {
      badge: 'Huỷ đơn hàng',
      title: `Đơn hàng ${code} đã được huỷ`,
      message: refundVnd > 0 ? [refundText] : [],
      details: [
        { label: 'Mã đơn hàng', value: code, isHighlighted: true },
        { label: 'Lý do huỷ', value: why },
        { label: 'Đã thanh toán', value: vndText(prepaidVnd) },
        ...(feeVnd > 0 ? [{ label: 'Phí giữ cọc theo quy định', value: vndText(feeVnd) }] : []),
        ...(refundVnd > 0 ? [{ label: 'Khoản tiền hoàn trả', value: vndText(refundVnd), isHighlighted: true }] : []),
      ],
      action: openOrder(shopUrl),
      note: `Mọi thắc mắc về đối soát và thời gian nhận tiền hoàn, vui lòng phản hồi email này hoặc liên hệ hotline ${HOTLINE}.`,
    },
    shopUrl,
  );
  return {
    customerUserId: order.customerUserId,
    kind: 'order_cancelled',
    entityId: order.id,
    dedupeKey: `order:${order.id}:cancelled`,
    details: {
      orderCode: transferMemo(order.id),
      reason: cancellation?.reason,
      by: cancellation?.by,
      refundVnd,
      feeVnd,
    },
    email: { subject: `Đơn hàng ${code} đã được huỷ`, html, mailbox: 'orders' },
  };
};

/** `null` when the shop owes nothing. */
export const refundDueAlert = (order: IOrder, isToSource: boolean): IAlert | null => {
  const refundVnd = order.prepaidVnd - order.cancellationFeeVnd;
  if (refundVnd <= 0) return null;
  return {
    kind: 'refund_due',
    orderId: order.id,
    dedupeKey: `order:${order.id}:refund-due`,
    title: 'Đơn đã huỷ, cần hoàn tiền',
    lines: [
      `Mã đơn: ${transferMemo(order.id)}`,
      `Đã thu: ${vndText(order.prepaidVnd)}`,
      `Khoản khấu trừ đã duyệt: ${vndText(order.cancellationFeeVnd)}`,
      `Cần hoàn: ${vndText(refundVnd)}`,
      ...(isToSource
        ? [
            'Hệ thống tạo lệnh hoàn về đúng tài khoản đã thanh toán ở Tài chính → Hoàn tiền.',
            'KHÔNG chuyển khoản ngoài lệnh đó.',
          ]
        : [
            'Khách được mời gửi Yêu cầu hoàn tiền kèm tài khoản nhận trong đơn; khi có, duyệt ở Tài chính → Hoàn tiền (người duyệt khác người lập yêu cầu).',
          ]),
    ],
  };
};

/** `null` when the request was answered meanwhile. */
export const cancelRequestedAlert = (order: IOrder): IAlert | null => {
  const request = order.cancelRequest;
  if (request?.status !== 'PENDING') return null;
  const reason = CANCEL_REASONS[request.reason] ?? request.reason;
  return {
    kind: 'cancel_requested',
    orderId: order.id,
    dedupeKey: `order:${order.id}:cancel-request:${request.requestedAt.toISOString()}`,
    title: 'Khách yêu cầu huỷ đơn',
    lines: [
      `Mã đơn: ${transferMemo(order.id)}`,
      `Lý do: ${reason}${request.note ? ` – ${request.note}` : ''}`,
      `Đã thanh toán: ${vndText(order.prepaidVnd)}`,
    ],
  };
};

export const cancelRejectedNotice = (order: IOrder, note: string, shopUrl: string): ICustomerNotice => {
  const code = codeOf(order);
  const title = `Yêu cầu huỷ đơn ${code} chưa được chấp thuận`;
  const html = renderNotice(
    {
      badge: 'Yêu cầu huỷ đơn',
      title,
      details: [
        { label: 'Mã đơn hàng', value: code, isHighlighted: true },
        { label: 'Lý do từ chối', value: note },
      ],
      action: openOrder(shopUrl),
      note: `Nếu cần giải đáp thêm, vui lòng phản hồi email này hoặc liên hệ hotline Model Universe ${HOTLINE}.`,
    },
    shopUrl,
  );
  const askedAt = order.cancelRequest?.requestedAt.toISOString() ?? '';
  return {
    customerUserId: order.customerUserId,
    kind: 'order_cancel_rejected',
    entityId: order.id,
    dedupeKey: `order:${order.id}:cancel-rejected:${askedAt}`,
    details: { orderCode: transferMemo(order.id), note },
    email: { subject: title, html, mailbox: 'orders' },
  };
};

export const orderShippedNotice = (order: IOrder, shopUrl: string): ICustomerNotice => {
  const code = codeOf(order);
  const title = `Đơn hàng ${code} đã được giao cho đơn vị vận chuyển`;
  const notice = {
    badge: 'Đã xuất kho',
    title,
    message: ['Shop đã đóng gói xong. Bạn có thể xem tiến trình đơn trong tài khoản của mình.'],
    reportHours: reportHoursOf(order),
    details: [{ label: 'Mã đơn hàng', value: code, isHighlighted: true }],
    action: openOrder(shopUrl),
  };
  return {
    customerUserId: order.customerUserId,
    kind: 'order_shipped',
    entityId: order.id,
    dedupeKey: `email-shipped:${order.id}`,
    details: { orderId: order.id },
    email: { subject: title, html: renderNotice(notice, shopUrl), mailbox: 'orders' },
  };
};

export const orderDeliveredNotice = (order: IOrder, shopUrl: string): ICustomerNotice => {
  const code = codeOf(order);
  const title = `Đơn hàng ${code} đã được giao thành công`;
  const notice = {
    badge: 'Giao hàng thành công',
    title,
    message: [
      'Bạn có thể kiểm tra sản phẩm và gửi đánh giá để nhận tới +40 điểm thưởng tích lũy (Model Universe Rewards).',
    ],
    reportHours: reportHoursOf(order),
    details: [{ label: 'Mã đơn hàng', value: code, isHighlighted: true }],
    action: openOrder(shopUrl),
  };
  return {
    customerUserId: order.customerUserId,
    kind: 'order_delivered',
    entityId: order.id,
    dedupeKey: `email-delivered:${order.id}`,
    details: { orderId: order.id },
    email: { subject: title, html: renderNotice(notice, shopUrl), mailbox: 'orders' },
  };
};
