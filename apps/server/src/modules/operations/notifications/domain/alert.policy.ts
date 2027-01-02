export const TOPICS = ['orders', 'shipping', 'payments', 'requests', 'system'] as const;
/** Every topic can have its own Telegram group. */
export type Topic = (typeof TOPICS)[number];

/** What a group writes after `/ketnoi` to follow the topic. */
export const TOPIC_TEXTS: Readonly<Record<Topic, { command: string; label: string; covers: string }>> = {
  orders: {
    command: 'donhang',
    label: 'đơn hàng',
    covers: 'đơn mới, đơn chờ xác nhận quá lâu, khách yêu cầu huỷ đơn',
  },
  shipping: {
    command: 'vanchuyen',
    label: 'vận chuyển',
    covers: 'tạo vận đơn, lỗi tạo vận đơn, giao không thành công, kiện lệch cân, khách đổi lịch giao dịch trực tiếp',
  },
  payments: {
    command: 'thanhtoan',
    label: 'thanh toán và hoàn tiền',
    covers: 'khách đặt cọc, thanh toán cần kiểm tra, đơn huỷ cần hoàn tiền, lệnh hoàn tiền thất bại hoặc cần duyệt',
  },
  requests: {
    command: 'yeucau',
    label: 'yêu cầu của khách',
    covers:
      'tin nhắn liên hệ, thu cũ và đổi máy, cầm đồ, ký gửi, đổi trả, tích điểm đơn cũ, đánh giá sản phẩm, giữ hàng',
  },
  system: { command: 'hethong', label: 'hệ thống', covers: 'đối soát khuyến mãi, agent và marketing' },
};

/** Where each kind of alert goes. */
const TOPIC_OF = {
  order_placed: 'orders',
  confirmation_overdue: 'orders',
  cancel_requested: 'orders',
  shipment_created: 'shipping',
  shipment_failed: 'shipping',
  delivery_failed: 'shipping',
  shipment_progress: 'shipping',
  pack_discrepancy: 'shipping',
  meeting_change_requested: 'shipping',
  meeting_order_deposited: 'payments',
  cod_order_deposited: 'payments',
  payment_problem: 'payments',
  refund_due: 'payments',
  contact_received: 'requests',
  service_condition_proposal: 'requests',
  buyback_requested: 'requests',
  pawn_requested: 'requests',
  partner_listing_submitted: 'requests',
  return_requested: 'requests',
  point_claim_submitted: 'requests',
  review_posted: 'requests',
  reservation_placed: 'requests',
  promotion_reconciliation: 'system',
  catalog_issue: 'system',
  system_error: 'system',
} as const satisfies Record<string, Topic>;
export type AlertKind = keyof typeof TOPIC_OF;

export const ALERT_STATUSES = ['open', 'resolved'] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

export const ALERT_KINDS = Object.keys(TOPIC_OF) as AlertKind[];
/** The admin site pops these up while it is open. */
export const LIVE_KINDS = ALERT_KINDS.filter((kind) => TOPIC_OF[kind] === 'orders');
/** Routine or technical: in the admin site and on Telegram, never by email (owner, 2026-12-13). */
const NOT_EMAILED: ReadonlySet<AlertKind> = new Set<AlertKind>([
  'shipment_created',
  'review_posted',
  'system_error',
  'catalog_issue',
]);

export const kindsOf = (topic: Topic): AlertKind[] => ALERT_KINDS.filter((kind) => TOPIC_OF[kind] === topic);

/** Everything but what concerns the main admin alone. */
export const SHARED_KINDS = ALERT_KINDS.filter((kind) => TOPIC_OF[kind] !== 'system');

export const topicOf = (kind: AlertKind): Topic => TOPIC_OF[kind];
export const isEmailed = (kind: AlertKind): boolean => !NOT_EMAILED.has(kind);

const PRODUCT_KEY = /^catalog_issue:(\d+)$/;

/** The product that something is missing of; every other alert is about no product. */
export const productIdOf = ({ dedupeKey }: { readonly dedupeKey: string }): number | null => {
  const id = PRODUCT_KEY.exec(dedupeKey)?.[1];
  return id === undefined ? null : Number(id);
};

const ID = /^\d{1,9}$/;
/** The first words of a key, and the page of that record. */
const PAGES: Readonly<Record<string, string>> = {
  order: 'orders',
  hold: 'reservations',
  reservation: 'reservations',
  return: 'returns',
  partner: 'partners',
  'partner-listing': 'partner-listings',
  buyback: 'buyback',
  pawn: 'pawn',
  'point-claim': 'loyalty/claims',
  catalog_issue: 'products',
};
/** Lists on which the record is handled. */
const LISTS: Readonly<Record<string, string>> = {
  money: 'finance/refunds',
  contact: 'contacts',
  system_error: 'incidents',
  'promotion-reconciliation': 'pricing/reconciliation',
  checkout_session: 'finance',
};

/** The page of the admin site, below `/admin/`, where the work of an alert is done. */
export const pageOf = ({
  dedupeKey,
  orderId,
  page = null,
}: {
  readonly dedupeKey: string;
  readonly orderId: number | null;
  readonly page?: string | null;
}): string => {
  if (page !== null) return page;
  const [thing = '', id = ''] = dedupeKey.split(':');
  const list = LISTS[thing];
  if (list) return list;
  const records = PAGES[thing];
  if (records && ID.test(id)) return `${records}/${id}`;
  return orderId === null ? 'alerts' : `orders/${orderId}`;
};
