import type { operations } from '@mu/api-client';
import { DEFAULT_VOUCHER_POLICY } from '@mu/domain';
import { formatVnd } from '@mu/ui';
import { bodyOf } from '../../lib/api-answer';
import { shopApi } from '../../lib/shop-api';

export type PolicyName = operations['AdminPoliciesController_approve_v1']['parameters']['path']['name'];
export type Policy =
  operations['AdminPoliciesController_list_v1']['responses'][200]['content']['application/json']['items'][number];

interface ITerm {
  readonly label: string;
  /** What the shop's code can follow; a number is written, not chosen. */
  readonly options?: readonly (string | number)[];
  /** `rate` is kept as basis points and written in percent. */
  readonly unit?: 'days' | 'rate' | 'vnd';
  readonly min?: number;
  readonly max?: number;
}

interface IPolicyTerms {
  readonly title: string;
  readonly explanation: string;
  readonly terms: Readonly<Record<string, ITerm>>;
  /** What the form starts from before the first approval. */
  readonly startingValues?: Readonly<Record<string, unknown>>;
}

export const NAMES: readonly PolicyName[] = ['loyalty', 'voucher', 'reservation', 'pawn', 'marketplace', 'buyback'];

/** Checked with the values of v6.2 until a version is approved; the others take no new business before that. */
export const isInForceWithoutApproval = (name: PolicyName): boolean => name === 'voucher';

export const POLICIES: Readonly<Record<PolicyName, IPolicyTerms>> = {
  reservation: {
    title: 'Giữ hàng',
    explanation:
      '20–dưới 40%: 10 ngày; 40–dưới 50%: 15; 50–dưới 60%: 25; 60–dưới 70%: 30; 70–dưới 100%: 45. Hạn tính từ lần kích hoạt ban đầu. Đúng 100%: đã trả đủ.',
    terms: {
      priceBasis: { label: 'Giá làm căn cứ giữ hàng', options: ['net_merchandise'] },
      dayCutoff: { label: 'Cách tính ngày giữ', options: ['elapsed_24h'] },
      extensionMode: { label: 'Gia hạn được duyệt', options: ['original_start_tiers'] },
      ruleVersion: { label: 'Phiên bản quy tắc', options: ['hold-deposit-2026-10-28'] },
    },
    startingValues: {
      priceBasis: 'net_merchandise',
      dayCutoff: 'elapsed_24h',
      extensionMode: 'original_start_tiers',
      ruleVersion: 'hold-deposit-2026-10-28',
    },
  },
  loyalty: {
    title: 'Thành viên và điểm thưởng',
    explanation:
      'Điểm của hàng hoàn được đảo theo giá trị mô hình còn lại; điểm đã dùng tạo nợ được bù bằng điểm sau. Điểm chỉ được cộng sau thời gian kiểm soát đổi trả tính từ khi giao hàng.',
    terms: {
      rewardTable: { label: 'Bảng đổi thưởng', options: ['source_shared_v1'] },
      stacking: { label: 'Kết hợp ưu đãi', options: ['v6.2', 'marketplace_v1', 'one_primary'] },
      refundRounding: { label: 'Tính điểm khi hoàn hàng', options: ['cumulative_net'] },
      lifetimeRefund: { label: 'Điểm xét hạng của hàng hoàn', options: ['reverse_earned'] },
      voucherExpiryDays: { label: 'Hạn mã ưu đãi', unit: 'days', min: 1 },
      returnControlDays: { label: 'Kiểm soát đổi trả trước khi cộng điểm', unit: 'days', min: 0, max: 30 },
    },
  },
  pawn: {
    title: 'Cầm cố mô hình',
    explanation:
      'Lãi kép 0,3%/ngày, tổng lãi tối đa bằng gốc ban đầu. Kiểm giấy tờ và ghi nhận tiền thực tế; hợp đồng cũ giữ nguyên điều khoản đã chốt. Chỉ người có quyền pháp lý mới duyệt được.',
    terms: {
      calculation: { label: 'Phương pháp tính', options: ['compound_0_3_v2'] },
      cashFlowClock: { label: 'Kỳ dòng tiền', options: ['elapsed_24h_periods'] },
      legalMode: { label: 'Chế độ pháp lý', options: ['approved'] },
      approvalType: { label: 'Nguồn phê duyệt', options: ['owner_rate_0_3', 'owner_operational'] },
      legalReference: { label: 'Căn cứ duyệt pháp lý' },
      dailyRateBasisPoints: { label: 'Lãi cầm cố mỗi ngày', options: [30, 0], unit: 'rate' },
      dayCount: { label: 'Cách tính ngày lãi', options: ['completed_days'] },
      rounding: { label: 'Làm tròn lãi', options: ['nearest'] },
      graceDays: { label: 'Ân hạn trước khi xét xử lý tài sản', unit: 'days', min: 2, max: 2 },
      interestStopEvent: { label: 'Sự kiện dừng tính lãi', options: ['verified_repayment'] },
    },
    startingValues: {
      calculation: 'compound_0_3_v2',
      cashFlowClock: 'elapsed_24h_periods',
      legalMode: 'approved',
      approvalType: 'owner_rate_0_3',
      legalReference: 'docs/business/pawn-rate-0-3-amendment-2026-10-28.md',
      dailyRateBasisPoints: 30,
      dayCount: 'completed_days',
      rounding: 'nearest',
      graceDays: 2,
      interestStopEvent: 'verified_repayment',
    },
  },
  marketplace: {
    title: 'Đối tác bán hàng',
    explanation: 'Ký quỹ 10% là khoản riêng, vận chuyển báo giá theo từng người bán. Tiền đang tranh chấp bị giữ lại.',
    terms: {
      commissionBasisPoints: { label: 'Phí bán hàng', options: [500, 600, 700, 800, 1000, 1200], unit: 'rate' },
      guaranteeBasisPoints: { label: 'Ký quỹ người bán', options: [1000], unit: 'rate' },
      guaranteeRounding: { label: 'Cách làm tròn ký quỹ', options: ['ceil', 'floor', 'nearest'] },
      settlementDelayDays: { label: 'Chờ đối soát sau hoàn tất', unit: 'days', min: 0 },
      shippingAllocation: { label: 'Vận chuyển của người bán', options: ['per_seller_quote'] },
    },
  },
  buyback: {
    title: 'Thu mua mô hình',
    explanation: 'Kiểm định trước khi khách chấp nhận giá cuối và cửa hàng xác nhận trả tiền.',
    terms: { inboundCod: { label: 'COD chiều gửi mô hình thu mua', options: ['not_supported'] } },
  },
  voucher: {
    title: 'Ngưỡng lợi nhuận voucher',
    explanation:
      'Các kiểm tra lợi nhuận mọi voucher phải qua. Chỉ được đặt bằng hoặc chặt hơn quy tắc v6.2 của chủ shop.',
    terms: {
      keepPlainBps: { label: 'Lợi nhuận giữ lại khi dùng mã riêng', unit: 'rate', min: 8000, max: 10_000 },
      keepStackBps: { label: 'Lợi nhuận giữ lại khi cộng ưu đãi hạng', unit: 'rate', min: 7500, max: 10_000 },
      minimumProfitVnd: { label: 'Lãi tối thiểu mỗi đơn', unit: 'vnd', min: 50_000, max: 10_000_000 },
      minimumMarginBps: { label: 'Biên lãi tối thiểu trên tiền hàng', unit: 'rate', min: 500, max: 5000 },
      feeBps: { label: 'Phí trên tiền thu', unit: 'rate', min: 0, max: 2000 },
      pointReserveVnd: { label: 'Dự phòng mỗi điểm tích', unit: 'vnd', min: 1120, max: 10_000 },
      pricingApproval: { label: 'Giá niêm yết được tính', options: ['recorded', 'required'] },
    },
    startingValues: { ...DEFAULT_VOUCHER_POLICY },
  },
};

const VALUES: Readonly<Record<string, string>> = {
  owner_rate_0_3: 'Chủ shop chỉ định 0,3%/ngày, trần lãi bằng gốc',
  owner_operational: 'Chủ shop duyệt vận hành nội bộ, 0% lãi',
  net_merchandise: 'Giá mô hình thực trả',
  elapsed_24h: 'Chu kỳ đủ 24 giờ',
  source_shared_v1: 'Bảng chung trong tài liệu nguồn v1',
  one_primary: 'Một ưu đãi chính',
  cumulative_net: 'Làm tròn xuống điểm trên giá trị mô hình còn lại',
  reverse_earned: 'Đảo điểm của hàng hoàn',
  completed_days: 'Tính số ngày đã hoàn tất',
  ceil: 'Làm tròn lên',
  floor: 'Làm tròn xuống',
  nearest: 'Làm tròn đến đồng gần nhất',
  per_seller_quote: 'Báo giá từng chuyến của người bán',
  not_supported: 'Chưa hỗ trợ',
  verified_repayment: 'Dừng tính lãi khi xác minh đủ tiền chuộc',
  'v6.2': 'Quy tắc v6.2: 1 mã chính và 1 ưu đãi hạng',
  marketplace_v1: 'Cộng dồn kiểu sàn (đã thay)',
  recorded: 'Giá đang đăng, trừ khi khác giá đã duyệt',
  required: 'Chỉ giá đã duyệt',
  compound_0_3_v2: 'Lãi kép, trần bằng gốc',
  elapsed_24h_periods: 'Thời gian thực / 24h; chia kỳ khi trả gốc',
  simulation: 'Chỉ mô phỏng',
  approved: 'Đã hoàn tất duyệt pháp lý',
  original_start_tiers: 'Theo mốc mới, giữ thời điểm bắt đầu',
  'hold-deposit-2026-10-28': 'Cọc từ 20%, bảng hạn 28/10/2026',
};

/** The terms by the names people know, and what older versions kept besides them. */
export const termLabel = (name: PolicyName, key: string): string =>
  POLICIES[name].terms[key]?.label ?? (key === 'legalApprovedBy' ? 'Mã người ghi nhận duyệt pháp lý' : key);

export const valueText = (name: PolicyName, key: string, value: unknown): string => {
  if (typeof value !== 'number') return VALUES[String(value)] ?? String(value);
  switch (POLICIES[name].terms[key]?.unit) {
    case 'rate':
      return `${(value / 100).toLocaleString('vi-VN')}%`;
    case 'vnd':
      return formatVnd(value);
    case 'days':
      return `${value} ngày`;
    default:
      return String(value);
  }
};

/** What somebody typed or chose, by term. */
export type TermTexts = Readonly<Record<string, string>>;

export const textsOf = (name: PolicyName, settings: Readonly<Record<string, unknown>>): TermTexts =>
  Object.fromEntries(
    Object.entries(POLICIES[name].terms).map(([key, { unit, options }]) => {
      const value = settings[key];
      if (typeof value === 'number' && unit === 'rate' && !options) return [key, String(value / 100).replace('.', ',')];
      return [key, typeof value === 'string' || typeof value === 'number' ? String(value) : ''];
    }),
  );

/** The settings to approve, with an error for each term that is not filled in well. */
export const readTerms = (
  name: PolicyName,
  texts: TermTexts,
): { readonly settings: Record<string, string | number>; readonly errors: Readonly<Record<string, string>> } => {
  const settings: Record<string, string | number> = {};
  const errors: Record<string, string> = {};
  for (const [key, { options, unit, min = 0, max = Number.MAX_SAFE_INTEGER }] of Object.entries(POLICIES[name].terms)) {
    const text = (texts[key] ?? '').trim();
    if (options) {
      const chosen = options.find((option) => String(option) === text);
      if (chosen === undefined) errors[key] = 'Hãy chọn điều khoản.';
      else settings[key] = chosen;
    } else if (unit) {
      const typed = text ? Number(text.replace(',', '.')) : Number.NaN;
      const value = unit === 'rate' ? Math.round(typed * 100) : typed;
      if (Number.isSafeInteger(value) && value >= min && value <= max) settings[key] = value;
      else errors[key] = `Cần một số ${rangeText(name, key)}.`;
    } else if (text.length >= 8) settings[key] = text;
    else errors[key] = 'Hãy ghi căn cứ, ít nhất 8 ký tự.';
  }
  return { settings, errors };
};

export const rangeText = (name: PolicyName, key: string): string => {
  const { min = 0, max } = POLICIES[name].terms[key] ?? {};
  const from = `từ ${valueText(name, key, min)}`;
  return max === undefined ? from : `${from} đến ${valueText(name, key, max)}`;
};

const PER_PAGE = 100;

/** Every approved version, the latest of each name first. */
export const loadPolicies = async (): Promise<Policy[]> => {
  const versions = await Promise.all(
    NAMES.map(async (name) =>
      bodyOf(await shopApi.GET('/api/v1/admin/policies', { params: { query: { name, page: 1, perPage: PER_PAGE } } })),
    ),
  );
  return versions.flatMap(({ items }) => items);
};
