import type { operations } from '@mu/api-client';
import { bodyOf } from '../../lib/api-answer';
import { shopApi } from '../../lib/shop-api';

export type Order = operations['AdminOrderController_get_v1']['responses'][200]['content']['application/json'];
export type OrderRow =
  operations['AdminOrderController_list_v1']['responses'][200]['content']['application/json']['items'][number];
export type OrderStatus = Order['status'];
export type SalesChannel = Order['salesChannel'];
type CancelReason = NonNullable<Order['cancelReason']>;

export const loadOrder = async (orderId: number): Promise<Order> =>
  bodyOf(await shopApi.GET('/api/v1/admin/orders/{orderId}', { params: { path: { orderId } } }));

export const orderPath = (id: number): string => `/orders/${id}`;
/** What customers call an order, also as the memo of a transfer. */
export const orderCode = (id: number): string => `MU${id}`;

export const STATUS_LABELS: Readonly<Record<OrderStatus, string>> = {
  PROCESSING: 'Chờ xử lý',
  SHIPPED: 'Đang giao',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
};
export const CHANNEL_LABELS: Readonly<Record<SalesChannel, string>> = {
  WEBSITE: 'Website',
  COUNTER: 'Tại cửa hàng',
  ASSISTED: 'Chat / điện thoại',
};
export const CANCEL_REASON_LABELS: Readonly<Record<CancelReason, string>> = {
  changed_mind: 'Khách đổi ý, không muốn mua nữa',
  wrong_address: 'Muốn đổi địa chỉ hoặc thông tin nhận hàng',
  wrong_item: 'Đặt nhầm sản phẩm hoặc số lượng',
  found_better_price: 'Tìm được giá tốt hơn',
  delivery_too_slow: 'Thời gian giao hàng quá lâu',
  duplicate_order: 'Đặt trùng đơn',
  customer_request: 'Khách hàng yêu cầu hủy',
  out_of_stock: 'Hết hàng hoặc sản phẩm lỗi khi kiểm tra',
  customer_unreachable: 'Không liên lạc được với khách',
  payment_not_received: 'Không nhận được thanh toán',
  address_unserviceable: 'Đơn vị vận chuyển không giao tới địa chỉ',
  suspected_fraud: 'Nghi ngờ gian lận',
  payment_timeout: 'Quá hạn thanh toán',
  other: 'Lý do khác',
};
export const CANCELLED_BY_LABELS = { customer: 'khách hàng', staff: 'cửa hàng', system: 'hệ thống' } as const;

/** The upfront transfer of the order is still missing, so nothing leaves the shop. */
export const awaitsUpfront = ({
  status,
  prepaidVnd,
  upfrontDueVnd,
}: Pick<Order, 'status' | 'prepaidVnd' | 'upfrontDueVnd'>): boolean =>
  status === 'PROCESSING' && prepaidVnd < upfrontDueVnd;

export const hasOpenCancelRequest = ({ status, cancelRequest }: Pick<Order, 'status' | 'cancelRequest'>): boolean =>
  status === 'PROCESSING' && cancelRequest?.status === 'PENDING';

/** The shop can accept the order now. */
export const isConfirmable = (
  order: Pick<Order, 'status' | 'confirmedAt' | 'prepaidVnd' | 'upfrontDueVnd' | 'cancelRequest'>,
): boolean =>
  order.status === 'PROCESSING' && order.confirmedAt === null && !awaitsUpfront(order) && !hasOpenCancelRequest(order);

/**
 * What the customer still pays. The server says it for the list only; for one order this is the one amount of the page
 * that is not taken over, and the server compares it with its own before it books any money.
 */
export const outstandingOf = ({ status, paymentStatus, totalVnd, prepaidVnd }: Order): number =>
  status === 'CANCELLED' || paymentStatus === 'PAID' ? 0 : Math.max(0, totalVnd - prepaidVnd);
