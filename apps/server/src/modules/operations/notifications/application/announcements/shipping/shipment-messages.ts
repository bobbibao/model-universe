import { transferMemo } from '@mu/domain';
import type { IOrder } from '../../../../../sales/orders/index.js';
import type { IParcelInfo } from '../../../../../sales/shipping/index.js';
import { renderNotice } from '../notice-email.js';
import { vndText } from '#common/domain/vnd-text.js';
import type { IAlert, ICustomerNotice } from '../../notices/notices.service.js';
import { codeOf, HOTLINE, reportHoursOf } from '../orders/order-messages.js';

const MOVES = {
  PICKED_UP: { kind: 'order_shipment_picked_up', text: 'Đã lấy hàng' },
  IN_TRANSIT: { kind: 'order_shipment_in_transit', text: 'Đang vận chuyển' },
  OUT_FOR_DELIVERY: { kind: 'order_shipment_out_for_delivery', text: 'Đang giao hàng' },
  DELIVERED: { kind: 'order_shipment_delivered', text: 'Giao hàng thành công' },
  DELIVERY_FAILED: { kind: 'order_shipment_failed', text: 'Giao hàng không thành công' },
  RETURNING: { kind: 'order_shipment_returning', text: 'Đang hoàn hàng về shop' },
  RETURNED: { kind: 'order_shipment_returned', text: 'Đã hoàn hàng về shop' },
  EXCEPTION: { kind: 'order_shipment_exception', text: 'Đơn hàng gặp sự cố, shop đang xử lý' },
} as const;

/** The customer holds the parcel now, or will today. */
const OPENED_SOON: ReadonlySet<keyof typeof MOVES> = new Set(['OUT_FOR_DELIVERY', 'DELIVERED']);

interface IMove {
  readonly eventId: string;
  readonly status: keyof typeof MOVES;
  readonly reason: string | null;
}

const carrierOf = ({ carrierName }: IParcelInfo) => carrierName ?? 'Đơn vị vận chuyển';
const trackingOf = ({ trackingUrl }: IParcelInfo, orderId: number, shopUrl: string) =>
  trackingUrl ?? `${shopUrl}/vi/order-history?order=${orderId}`;

export const waybillAlert = (order: IOrder, parcel: IParcelInfo, shipmentId: number): IAlert => ({
  kind: 'shipment_created',
  orderId: order.id,
  dedupeKey: `shipment:${shipmentId}:created`,
  title: 'Đã tạo vận đơn',
  lines: [
    `Mã đơn: ${transferMemo(order.id)}`,
    `Đơn vị vận chuyển: ${carrierOf(parcel)}`,
    `Mã vận đơn: ${parcel.trackingCode ?? ''}`,
    `Khách hàng: ${order.recipientName}`,
    `COD: ${vndText(parcel.codAmountVnd)}`,
    `Phí vận chuyển: ${vndText(parcel.shippingFeeVnd)}`,
    `Trạng thái: Chờ ${carrierOf(parcel)} lấy hàng`,
    parcel.trackingUrl === null ? '' : `Theo dõi: ${parcel.trackingUrl}`,
  ],
});

export const waybillNotice = (
  order: IOrder,
  parcel: IParcelInfo,
  shipmentId: number,
  shopUrl: string,
): ICustomerNotice => {
  const code = codeOf(order);
  const carrierName = carrierOf(parcel);
  const trackingNumber = parcel.trackingCode ?? '';
  const { codAmountVnd } = parcel;
  const subject = `Đơn ${code} đã có mã vận đơn ${carrierName} ${trackingNumber}`;
  const html = renderNotice(
    {
      subject,
      badge: 'Vận đơn',
      title: `Đơn hàng ${code} đã có mã vận đơn`,
      message: [
        `Xin chào ${order.recipientName}, đơn hàng của bạn đã được đóng gói và đang chờ ${carrierName} lấy hàng.`,
      ],
      details: [
        { label: 'Mã đơn hàng', value: code, isHighlighted: true },
        { label: 'Đơn vị vận chuyển', value: carrierName },
        { label: 'Mã vận đơn', value: trackingNumber, isHighlighted: true },
        ...(parcel.parcelCount > 1 ? [{ label: 'Kiện', value: `${parcel.parcelIndex}/${parcel.parcelCount}` }] : []),
        {
          label: 'Thu khi nhận hàng',
          value: codAmountVnd > 0 ? vndText(codAmountVnd) : 'Không thu thêm',
          isHighlighted: true,
        },
      ],
      action: { text: 'Tra cứu hành trình vận đơn', url: trackingOf(parcel, order.id, shopUrl) },
      note: `Cần hỗ trợ? Hãy phản hồi email này hoặc liên hệ hotline Model Universe ${HOTLINE}.`,
    },
    shopUrl,
  );
  return {
    customerUserId: order.customerUserId,
    kind: 'order_shipment_created',
    entityId: order.id,
    dedupeKey: `shipment:${shipmentId}:created-customer`,
    details: {
      orderCode: transferMemo(order.id),
      carrierName,
      trackingNumber,
      codAmountVnd,
      shippingFeeVnd: parcel.shippingFeeVnd,
      status: `Chờ ${carrierName} lấy hàng`,
      trackingUrl: trackingOf(parcel, order.id, shopUrl),
    },
    email: { subject, html, mailbox: 'orders' },
  };
};

export const waybillFailedAlert = (failure: {
  readonly orderId: number;
  readonly requestKey: string;
  readonly reason: string;
  readonly isUnanswered: boolean;
}): IAlert => ({
  kind: 'shipment_failed',
  orderId: failure.orderId,
  dedupeKey: `order:${failure.orderId}:waybill-failed:${failure.requestKey}`,
  title: 'Cảnh báo tạo vận đơn',
  lines: [
    `Mã đơn: ${transferMemo(failure.orderId)}`,
    `Lỗi: ${failure.reason}`,
    failure.isUnanswered
      ? 'Hãng chưa trả lời nên vận đơn có thể đã được tạo: tra cứu ở hãng trước khi tạo lại.'
      : 'Trạng thái: Cần nhân viên kiểm tra.',
  ],
});

export const parcelMovedNotice = (
  order: IOrder,
  parcel: IParcelInfo,
  { eventId, status, reason }: IMove,
  shopUrl: string,
): ICustomerNotice => {
  const { kind, text } = MOVES[status];
  const code = codeOf(order);
  const carrierName = carrierOf(parcel);
  const trackingNumber = parcel.trackingCode ?? '';
  const title = `Đơn hàng ${code}: ${text}`;
  const trackingUrl = trackingOf(parcel, order.id, shopUrl);
  const html = renderNotice(
    {
      badge: 'Cập nhật vận chuyển',
      title,
      message: [`Xin chào ${order.recipientName}, bạn có thể xem hành trình của kiện hàng bằng nút bên dưới.`],
      ...(OPENED_SOON.has(status) && { reportHours: reportHoursOf(order) }),
      details: [
        { label: 'Mã đơn hàng', value: code, isHighlighted: true },
        { label: 'Đơn vị vận chuyển', value: carrierName },
        { label: 'Mã vận đơn', value: trackingNumber, isHighlighted: true },
        { label: 'Trạng thái kiện hàng', value: text },
        ...(reason ? [{ label: 'Ghi chú vận chuyển', value: reason }] : []),
      ],
      action: { text: 'Tra cứu hành trình vận đơn', url: trackingUrl },
      note: `Cần hỗ trợ giao lại hoặc thay đổi thông tin nhận? Hãy phản hồi email này hoặc liên hệ hotline Model Universe ${HOTLINE}.`,
    },
    shopUrl,
  );
  return {
    customerUserId: order.customerUserId,
    kind,
    entityId: order.id,
    dedupeKey: `shipment-event:${eventId}`,
    details: {
      orderCode: transferMemo(order.id),
      carrierName,
      trackingNumber,
      trackingUrl,
      codAmountVnd: parcel.codAmountVnd,
      reason,
    },
    email: { subject: title, html, mailbox: 'orders' },
  };
};

export const parcelMovedAlert = (order: IOrder, parcel: IParcelInfo, { eventId, status, reason }: IMove): IAlert => {
  const code = transferMemo(order.id);
  const tracking = `Mã vận đơn: ${parcel.trackingCode ?? ''}`;
  if (status === 'DELIVERY_FAILED' || status === 'EXCEPTION')
    return {
      kind: 'delivery_failed',
      orderId: order.id,
      dedupeKey: `shipment-event:${eventId}:admin`,
      title: 'Giao hàng thất bại',
      lines: [`Mã đơn: ${code}`, tracking, `Lý do: ${reason ?? 'Không rõ'}`, 'Trạng thái: Chờ xử lý.'],
    };
  const { text } = MOVES[status];
  return {
    kind: 'shipment_progress',
    orderId: order.id,
    dedupeKey: `shipment-event:${eventId}:progress`,
    title: `${text} · ${code}`,
    lines: [
      `Mã đơn: ${code}`,
      `Khách hàng: ${order.recipientName}`,
      `Đơn vị vận chuyển: ${carrierOf(parcel)}`,
      tracking,
      `Trạng thái mới: ${text}`,
      parcel.codAmountVnd > 0 ? `COD: ${vndText(parcel.codAmountVnd)}` : '',
      parcel.trackingUrl === null ? '' : `Theo dõi: ${parcel.trackingUrl}`,
    ],
  };
};

export const parcelHeavierAlert = (
  { orderId, parcelIndex, parcelCount, productNames }: IParcelInfo,
  weighed: { readonly shipmentId: number; readonly bookedWeightGram: number; readonly carrierWeightGram: number },
): IAlert => ({
  kind: 'pack_discrepancy',
  orderId,
  dedupeKey: `shipment:${weighed.shipmentId}:weight:${weighed.carrierWeightGram}`,
  title: 'Cân nặng kiện bị lệch',
  lines: [
    `Mã đơn: ${transferMemo(orderId)} · Kiện ${parcelIndex}/${parcelCount}`,
    `Hãng tính: ${weighed.carrierWeightGram} g · Kế hoạch đóng gói: ${weighed.bookedWeightGram} g`,
    `Kiểm tra kích thước đóng gói của: ${productNames.join(', ') || 'các sản phẩm trong kiện'}`,
  ],
});
