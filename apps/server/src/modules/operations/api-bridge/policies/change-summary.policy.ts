import { listPriceVnd } from '@mu/domain';
import { vndText } from '#common/domain/vnd-text.js';

type Input = Readonly<Record<string, unknown>>;

/** One line of a confirmation. */
export interface IFact {
  readonly label: string;
  readonly value: string;
}

/** Fields as staff know them. Every field of a change that needs a code is here; others show their own name. */
const LABELS: Readonly<Record<string, string>> = {
  account: 'Tài khoản nhận',
  accountName: 'Chủ tài khoản',
  action: 'Bước',
  ads_google: 'Quảng cáo Google',
  ads_meta: 'Quảng cáo Meta',
  ads_tiktok: 'Quảng cáo TikTok',
  adText: 'Nội dung quảng cáo',
  amountVnd: 'Số tiền',
  available: 'Điểm hiện có',
  bank: 'Ngân hàng',
  bankName: 'Ngân hàng',
  bankVerified: 'Đã đối chiếu tài khoản ngân hàng',
  budgetVnd: 'Ngân sách',
  categories: 'Danh mục',
  category: 'Danh mục',
  change: 'Thay đổi',
  channel: 'Kênh',
  code: 'Mã',
  conditionMatchesApproved: 'Tình trạng đúng như đã duyệt',
  confirmTotalVnd: 'Tổng tiền tối đa',
  contractId: 'Hợp đồng cầm cố',
  correction: 'Cách sửa',
  customer: 'Khách',
  daily_vnd: 'Mỗi ngày',
  dailyBudgetVnd: 'Ngân sách mỗi ngày',
  days: 'Số ngày',
  decision: 'Quyết định',
  description: 'Mô tả',
  details: 'Chi tiết',
  discountPercent: 'Giảm (%)',
  draftId: 'Bản nháp quảng cáo',
  durationDays: 'Số ngày chạy',
  email: 'Email',
  enabled: 'Bật',
  endsAt: 'Kết thúc',
  expiresAt: 'Hết hạn',
  externalReference: 'Mã giao dịch',
  facebook_post: 'Bài Facebook',
  guaranteeId: 'Khoản bảo đảm',
  handoverVerified: 'Đã giao nhận hàng',
  headline: 'Tiêu đề',
  holder: 'Chủ tài khoản',
  holderName: 'Chủ tài khoản',
  identityVerified: 'Đã xem giấy tờ',
  inboundReference: 'Mã gửi trả',
  inspectedIssues: 'Lỗi tìm thấy',
  inspectionEvidenceIds: 'Ảnh kiểm tra',
  inventory: 'Tồn kho',
  isActive: 'Đang bật',
  isApproved: 'Duyệt',
  isConfirmed: 'Đã đọc và đồng ý',
  isForced: 'Vượt qua cảnh báo',
  isHandoverVerified: 'Đã giao nhận hàng',
  isMoneyVerified: 'Đã kiểm tra tiền',
  items: 'Sản phẩm',
  key: 'Mục',
  keyword: 'Từ khóa',
  kind: 'Loại',
  lineRefunds: 'Từng món',
  listingId: 'Tin đăng',
  listPriceVnd: 'Giá niêm yết',
  margin_floor_pct: 'Lãi tối thiểu (%)',
  maskedAccount: 'Số tài khoản',
  max_spend_ratio_pct: 'Chi quảng cáo tối đa (% doanh thu)',
  memberPriceVnd: 'Giá thành viên',
  merchandiseVnd: 'Tiền hàng',
  message: 'Nội dung',
  mode: 'Cách sửa',
  moneyVerified: 'Đã kiểm tra tiền',
  monthly_ad_cap_vnd: 'Quảng cáo tối đa mỗi tháng',
  name: 'Tên',
  note: 'Ghi chú',
  number: 'Số tài khoản',
  obstacle: 'Điều cản trở',
  ops_tasks: 'Việc vận hành',
  optionId: 'Phương án',
  orderId: 'Đơn hàng',
  orderIds: 'Đơn hàng',
  orderItemId: 'Món',
  outcome: 'Kết quả',
  outstandingVnd: 'Còn phải thu',
  paidVnd: 'Đã trả',
  paymentStatus: 'Thanh toán',
  per_campaign_vnd: 'Tối đa mỗi chiến dịch',
  per_day_vnd: 'Tối đa mỗi ngày',
  percent: 'Giảm (%)',
  phone: 'Điện thoại',
  photoIds: 'Ảnh chuyển khoản',
  pointsDelta: 'Điểm thêm hoặc bớt',
  priceVnd: 'Giá niêm yết',
  principalVnd: 'Tiền vay',
  productId: 'Sản phẩm',
  productIds: 'Sản phẩm',
  productName: 'Sản phẩm',
  promotion: 'Khuyến mãi',
  quantity: 'Số lượng',
  rationale: 'Vì sao',
  reason: 'Lý do',
  recipientName: 'Người nhận',
  refundableVnd: 'Có thể hoàn',
  refundId: 'Khoản hoàn',
  refundVnd: 'Tiền hoàn',
  requestId: 'Yêu cầu thu mua',
  reservationId: 'Lần giữ hàng',
  retention_days: 'Số ngày lưu',
  returnId: 'Đơn trả hàng',
  revenue_target_vnd: 'Mục tiêu doanh thu',
  sellingPriceVnd: 'Giá bán S',
  seriousDamage: 'Hư hỏng nặng',
  settings: 'Thiết lập',
  shippingVnd: 'Phí giao',
  sku: 'SKU',
  startsAt: 'Bắt đầu',
  status: 'Trạng thái',
  stock: 'Tồn kho',
  summary: 'Tóm tắt',
  threadId: 'Đề xuất',
  title: 'Tên',
  totalVnd: 'Tổng tiền',
  type: 'Loại',
  value: 'Giá trị',
  version: 'Phiên bản',
  work: 'Sẽ làm',
};

/** The settings of the agent, as their page names them. */
const WORDS: Readonly<Record<string, string>> = {
  'approvals.high.two_person': 'Hai người duyệt việc rủi ro cao',
  'assistant.budget': 'Ngân sách trợ lý khách hàng',
  'assistant.memory': 'Trí nhớ về khách',
  'assistant.reflexes': 'Câu trả lời trợ lý học được',
  auto: 'tự động',
  autonomy: 'Mức tự chủ',
  'brand.approved': 'Duyệt thương hiệu',
  'growth.caps': 'Ngân sách quảng cáo',
  'growth.enabled': 'Cho AI hoạt động',
  'growth.goal': 'Mục tiêu tháng',
  'market.trend_keywords': 'Từ khóa xu hướng',
};
/** They only hold the fields a person cares about. */
const WRAPPERS = /^(change|correction|value)$/;
/** They are for the machine: the shop compares them by itself. */
const TECHNICAL = /^(expected\w+|requestKey|id)$/;
/** Long enough for everything the shop takes from an application at a time; what is cut off is said. */
const MAX_ITEMS = 50;
const MAX_TEXT = 3000;

const valueText = (key: string, value: unknown): string => {
  if (typeof value === 'boolean') return value ? 'có' : 'không';
  if (typeof value === 'number') return /vnd$/i.test(key) ? vndText(value) : String(value);
  const text = typeof value === 'string' ? (WORDS[value] ?? value) : JSON.stringify(value);
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;
};
const isObject = (value: unknown): value is Input => typeof value === 'object' && value !== null;

const within = (key: string, label: string, fact: IFact): IFact =>
  WRAPPERS.test(key) ? fact : { ...fact, label: `${label}, ${fact.label}` };

/** `null` and what is not there say nothing. */
const factsOf = (key: string, label: string, value: unknown): IFact[] => {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) {
    const shown = value.slice(0, MAX_ITEMS).map((item) =>
      isObject(item)
        ? askedFacts(item)
            .map((fact) => `${fact.label}: ${fact.value}`)
            .join(', ')
        : valueText(key, item),
    );
    const rest = value.length - shown.length;
    return shown.length ? [{ label, value: [...shown, ...(rest > 0 ? [`và ${rest} mục nữa`] : [])].join('; ') }] : [];
  }
  // Customers see R, which the shop works out of S.
  if (key === 'sellingPriceVnd' && typeof value === 'number')
    return [value, listPriceVnd(value)].map((amount, index) => ({
      label: index === 0 ? label : 'Giá niêm yết',
      value: vndText(amount),
    }));
  if (isObject(value)) return askedFacts(value).map((fact) => within(key, label, fact));
  return [{ label, value: valueText(key, value) }];
};

/** Everything a person asks for, so that nothing happens they did not read. */
export const askedFacts = (input: Input): IFact[] =>
  Object.entries(input).flatMap(([key, value]) => (TECHNICAL.test(key) ? [] : factsOf(key, LABELS[key] ?? key, value)));

/** Of how things are now only what we have a word for: an answer has hundreds of fields. */
export const knownFacts = (state: unknown): IFact[] => {
  if (!isObject(state) || Array.isArray(state)) return [];
  return Object.entries(state).flatMap(([key, value]) => {
    const label = LABELS[key];
    if (label === undefined || Array.isArray(value)) return [];
    if (!isObject(value)) return factsOf(key, label, value);
    return knownFacts(value).map((fact) => within(key, label, fact));
  });
};

export const hasLabel = (field: string): boolean => TECHNICAL.test(field) || field in LABELS;
