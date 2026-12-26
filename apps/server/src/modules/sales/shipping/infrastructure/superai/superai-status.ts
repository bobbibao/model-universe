import type { ShipmentStatus } from '../../domain/shipments/shipment.entity.js';

/** SuperAI's status codes: docs.superai.vn, "Trạng Thái Đơn Hàng". */
const STATUSES: Readonly<Record<string, ShipmentStatus>> = {
  '1': 'CREATED', // Chờ Duyệt
  '2': 'AWAITING_PICKUP', // Chờ Lấy Hàng
  '3': 'AWAITING_PICKUP', // Đang Lấy Hàng
  '4': 'PICKED_UP', // Đã Lấy Hàng
  '5': 'AWAITING_PICKUP', // Hoãn Lấy Hàng
  '6': 'EXCEPTION', // Không Lấy Được
  '7': 'IN_TRANSIT', // Đang Nhập Kho
  '8': 'IN_TRANSIT', // Đã Nhập Kho
  '9': 'IN_TRANSIT', // Đang Chuyển Kho Giao
  '10': 'IN_TRANSIT', // Đã Chuyển Kho Giao
  '23': 'IN_TRANSIT', // Đang Vận Chuyển
  '11': 'OUT_FOR_DELIVERY', // Đang Giao Hàng
  '12': 'DELIVERED', // Đã Giao Hàng Toàn Bộ
  '16': 'DELIVERED', // Đã Đối Soát Giao Hàng
  '13': 'EXCEPTION', // Đã Giao Hàng Một Phần: staff check what came back
  '14': 'DELIVERY_FAILED', // Hoãn Giao Hàng
  '15': 'DELIVERY_FAILED', // Không Giao Được
  '24': 'RETURNING', // Xác Nhận Hoàn
  '18': 'RETURNING', // Đang Chuyển Kho Trả
  '19': 'RETURNING', // Đã Chuyển Kho Trả
  '20': 'RETURNING', // Đang Trả Hàng
  '22': 'RETURNING', // Hoãn Trả Hàng
  '21': 'RETURNED', // Đã Trả Hàng
  '17': 'RETURNED', // Đã Đối Soát Trả Hàng
  '26': 'EXCEPTION', // Không Trả Được
  '25': 'EXCEPTION', // Hàng Thất Lạc
  '27': 'EXCEPTION', // Đã Bồi Hoàn
  '0': 'CANCELLED', // Huỷ
};

/** SPX gets this one within a second of the booking. */
const MAYBE_ACCEPTANCE = '23';

export const readStatus = (code: string) => ({
  status: STATUSES[code] ?? null,
  carrierStatus: code,
  isMaybeAcceptance: code === MAYBE_ACCEPTANCE,
});

/** The public tracking pages by carrier; VNPost has none that takes a code. */
const TRACKING_PAGES: Readonly<Record<number, string>> = {
  2: 'https://donhang.ghn.vn/?order_code=',
  3: 'https://jtexpress.vn/vi/tracking?type=track&billcode=',
  4: 'https://viettelpost.vn/thong-tin-don-hang?peopleTracking=sender&orderNumber=',
  6: 'https://best-inc.vn/track?bills=',
  10: 'https://spx.vn/track?',
};

export const trackingUrlOf = (carrierId: number | null, carrierCode: string | null): string | null => {
  const page = carrierId === null ? undefined : TRACKING_PAGES[carrierId];
  return page !== undefined && carrierCode ? page + encodeURIComponent(carrierCode) : null;
};
