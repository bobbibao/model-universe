import { transferMemo } from '@mu/domain';
import type { IOrder } from '../../../../../sales/orders/index.js';
import { renderNotice } from '../notice-email.js';
import { vndText } from '#common/domain/vnd-text.js';
import type { IAlert, ICustomerNotice } from '../../notices/notices.service.js';
import { codeOf, HOTLINE, openOrder, timeText } from '../orders/order-messages.js';

interface IVisitChange {
  readonly orderId: number;
  readonly date: string;
  readonly slot: string;
}

/** `09-12` as `09h–12h`. */
export const slotText = (slot: string): string => `${slot.replace('-', 'h–')}h`;

export const meetingChangeAlert = ({ orderId, date, slot }: IVisitChange, eventId: string): IAlert => ({
  kind: 'meeting_change_requested',
  orderId,
  dedupeKey: `order:${orderId}:meeting-change:${eventId}`,
  title: 'Khách đề nghị đổi lịch giao dịch trực tiếp',
  lines: [`Mã đơn: ${transferMemo(orderId)}`, `Thời gian đề xuất: ${date} (${slotText(slot)})`],
});

export const meetingConfirmedNotice = (
  order: IOrder,
  { address, at }: { readonly address: string; readonly at: string },
  shopUrl: string,
): ICustomerNotice => {
  const code = codeOf(order);
  const remainingVnd = Math.max(0, order.totalVnd - order.prepaidVnd);
  const subject = `Xác nhận lịch giao dịch đơn ${code}`;
  const html = renderNotice(
    {
      badge: 'Lịch hẹn Showroom',
      title: subject,
      subtitle: `Model Universe xác nhận lịch giao dịch trực tiếp cho đơn hàng ${code}.`,
      message: [
        `Xin chào ${order.recipientName}, lịch giao dịch trực tiếp tại showroom của bạn đã được xác nhận. Vui lòng kiểm tra thông tin chi tiết dưới đây:`,
      ],
      details: [
        { label: 'Mã đơn hàng', value: code, isHighlighted: true },
        { label: 'Địa điểm giao dịch', value: address },
        { label: 'Thời gian hẹn', value: timeText(new Date(at)), isHighlighted: true },
        { label: 'Số tiền thanh toán tại chỗ', value: vndText(remainingVnd) },
      ],
      action: openOrder(shopUrl),
      note: 'Bạn vui lòng mang theo mã đơn hàng và mã nhận hàng hiển thị trong tài khoản để nhân viên kiểm tra khi giao dịch. Nếu cần đổi lịch hẹn, vui lòng thông báo trước 2 giờ.',
    },
    shopUrl,
  );
  return {
    customerUserId: order.customerUserId,
    kind: 'order_meeting_confirmed',
    entityId: order.id,
    dedupeKey: `order:${order.id}:meeting-confirmed:${at}:${address}`,
    details: { orderCode: transferMemo(order.id), address, at, remainingVnd },
    email: { subject, html, mailbox: 'orders' },
  };
};

export const handoverNotice = (order: IOrder, balanceVnd: number, shopUrl: string): ICustomerNotice => {
  const code = codeOf(order);
  const subject = `Giao nhận thành công đơn hàng ${code}`;
  const html = renderNotice(
    {
      badge: 'Giao dịch hoàn tất',
      title: subject,
      subtitle: 'Cảm ơn bạn đã mua sắm tại Model Universe!',
      message: [
        `Xin chào ${order.recipientName}, đơn hàng ${code} đã được bàn giao thành công. Chúc bạn có trải nghiệm tuyệt vời cùng mẫu mô hình mới!`,
      ],
      details: [
        { label: 'Mã đơn hàng', value: code, isHighlighted: true },
        { label: 'Trạng thái', value: 'Đã nhận hàng thành công' },
        {
          label: 'Số tiền thanh toán tại chỗ',
          value: balanceVnd > 0 ? vndText(balanceVnd) : 'Đã thanh toán đủ',
          isHighlighted: true,
        },
      ],
      action: { ...openOrder(shopUrl), text: 'Xem chi tiết đơn hàng & Viết đánh giá' },
      note: `Cần hỗ trợ lắp ráp, bảo hành hoặc phụ kiện thay thế? Đừng ngần ngại liên hệ hotline Model Universe ${HOTLINE}.`,
    },
    shopUrl,
  );
  return {
    customerUserId: order.customerUserId,
    kind: 'order_handover_completed',
    entityId: order.id,
    dedupeKey: `order:${order.id}:handover`,
    details: { orderCode: transferMemo(order.id), balanceVnd },
    email: { subject, html, mailbox: 'orders' },
  };
};

export const handoverAlert = (order: IOrder, balanceVnd: number, method: 'cash' | 'transfer'): IAlert => ({
  kind: 'shipment_progress',
  orderId: order.id,
  dedupeKey: `order:${order.id}:handover-admin`,
  title: `Đã giao nhận trực tiếp · ${transferMemo(order.id)}`,
  lines: [
    `Mã đơn: ${transferMemo(order.id)}`,
    `Khách hàng: ${order.recipientName}`,
    balanceVnd > 0
      ? `Thu tại chỗ: ${vndText(balanceVnd)} (${method === 'transfer' ? 'chuyển khoản' : 'tiền mặt'})`
      : 'Đã thanh toán đủ trước',
    'Trạng thái: Đã giao.',
  ],
});
