import { DEFAULT_VOUCHER_POLICY, parseVoucherBuybacks, POINTS_HOLD_MAX_DAYS } from '@mu/domain';
import { formatVnd } from '@mu/ui';
import { percentText } from '../../../lib/utils/percent';
import type { PolicyName } from './policy';

type Value = string | number;

/** One rule somebody approves. The server checks each of them again. */
export interface ITerm {
  readonly key: string;
  readonly label: string;
  readonly kind: 'choice' | 'whole' | 'percent' | 'money' | 'text' | 'buybacks';
  readonly options?: readonly { readonly value: Value; readonly label: string }[];
  /** A percentage is kept as basis points: 8000 is 80%. */
  readonly min?: number;
  readonly max?: number;
}

const choice = (key: string, label: string, options: Readonly<Record<string, string>>): ITerm => ({
  ...{ key, label, kind: 'choice' },
  options: Object.entries(options).map(([value, text]) => ({ value, label: text })),
});
const rates = (key: string, label: string, bps: readonly number[]): ITerm => ({
  ...{ key, label, kind: 'choice' },
  options: bps.map((value) => ({ value, label: percentText(value) })),
});
const range = (kind: 'whole' | 'percent' | 'money', key: string, label: string, min: number, max?: number): ITerm => ({
  ...{ key, label, kind, min },
  ...(max !== undefined && { max }),
});

interface IPolicyTerms {
  readonly title: string;
  readonly about: string;
  readonly terms: readonly ITerm[];
  /** What the form starts from while nothing is approved. */
  readonly start?: Readonly<Record<string, unknown>>;
  /** The shop works with `start` until a first approval, instead of taking no new deals. */
  readonly isInForceByDefault?: boolean;
}

const ONE_NEAREST = { nearest: 'Làm tròn đến đồng gần nhất' } as const;

export const POLICIES: Readonly<Record<PolicyName, IPolicyTerms>> = {
  loyalty: {
    title: 'Thành viên và điểm thưởng',
    about:
      'Mỗi đơn dùng một mã chính. Điểm của hàng trả lại bị trừ theo giá trị còn lại của đơn; điểm đã dùng thành nợ và được bù bằng điểm sau. Điểm chỉ được cộng khi hết thời gian kiểm soát đổi trả, tính từ ngày giao hàng.',
    terms: [
      choice('rewardTable', 'Bảng đổi thưởng', { source_shared_v1: 'Bảng chung, bản 1' }),
      choice('stacking', 'Kết hợp ưu đãi', {
        'v6.2': 'Một mã chính và một ưu đãi hạng',
        marketplace_v1: 'Cộng dồn kiểu sàn (đã thay)',
        one_primary: 'Chỉ một ưu đãi chính',
      }),
      choice('refundRounding', 'Tính điểm khi trả hàng', {
        cumulative_net: 'Làm tròn xuống trên giá trị còn lại của đơn',
      }),
      choice('lifetimeRefund', 'Điểm xét hạng của hàng trả lại', { reverse_earned: 'Trừ lại điểm đã cộng' }),
      range('whole', 'voucherExpiryDays', 'Hạn dùng của mã đổi thưởng (ngày)', 1),
      range('whole', 'returnControlDays', 'Chờ bao lâu mới cộng điểm (ngày)', 0, POINTS_HOLD_MAX_DAYS),
    ],
  },
  voucher: {
    title: 'Ngưỡng lợi nhuận của mã ưu đãi',
    about:
      'Mọi mã ưu đãi phải đạt các ngưỡng này. Chỉ đặt được bằng hoặc chặt hơn ngưỡng mặc định. "Chỉ giá đã duyệt" chặn mã trên sản phẩm chưa có giá được duyệt.',
    terms: [
      range('percent', 'keepPlainBps', 'Giữ lại khi dùng riêng mã (%)', DEFAULT_VOUCHER_POLICY.keepPlainBps, 10_000),
      range('percent', 'keepStackBps', 'Giữ lại khi cộng ưu đãi hạng (%)', DEFAULT_VOUCHER_POLICY.keepStackBps, 10_000),
      range('money', 'minimumProfitVnd', 'Lãi ít nhất mỗi đơn', DEFAULT_VOUCHER_POLICY.minimumProfitVnd, 10_000_000),
      range('percent', 'minimumMarginBps', 'Biên lãi ít nhất (%)', DEFAULT_VOUCHER_POLICY.minimumMarginBps, 5000),
      range('percent', 'feeBps', 'Phí trên tiền thu (%)', DEFAULT_VOUCHER_POLICY.feeBps, 2000),
      range('money', 'pointReserveVnd', 'Dự phòng mỗi điểm', DEFAULT_VOUCHER_POLICY.pointReserveVnd, 10_000),
      {
        key: 'buybackBySkuVnd',
        kind: 'buybacks',
        label: 'Giá thu quy chuẩn cho mã ưu đãi khi giá thành viên trên 5 triệu đồng',
      },
      choice('pricingApproval', 'Giá được dùng để tính', {
        recorded: 'Giá đang bán, trừ khi khác giá đã duyệt',
        required: 'Chỉ giá đã duyệt',
      }),
    ],
    start: { ...DEFAULT_VOUCHER_POLICY },
    isInForceByDefault: true,
  },
  reservation: {
    title: 'Giữ hàng',
    about:
      'Cọc từ 20% đến dưới 40% giữ 10 ngày, dưới 50% giữ 15 ngày, dưới 60% giữ 25 ngày, dưới 70% giữ 30 ngày, dưới 100% giữ 45 ngày. Hạn tính từ lần cọc đầu tiên. Đủ 100% là đã trả hết.',
    terms: [
      choice('priceBasis', 'Giá dùng để tính cọc', { net_merchandise: 'Giá mô hình khách thực trả' }),
      choice('dayCutoff', 'Cách tính ngày giữ', { elapsed_24h: 'Mỗi ngày đủ 24 giờ' }),
      choice('extensionMode', 'Khi khách cọc thêm', {
        original_start_tiers: 'Theo mốc mới, giữ ngày bắt đầu ban đầu',
      }),
      choice('ruleVersion', 'Bảng hạn giữ', { 'hold-deposit-2026-10-28': 'Cọc từ 20%, bảng ngày 28/10/2026' }),
    ],
    start: {
      ...{ priceBasis: 'net_merchandise', dayCutoff: 'elapsed_24h', extensionMode: 'original_start_tiers' },
      ruleVersion: 'hold-deposit-2026-10-28',
    },
  },
  pawn: {
    title: 'Cầm cố mô hình',
    about:
      'Cho vay tối đa một nửa giá bán thực S. Lãi kép 0,3% mỗi ngày, tổng lãi không vượt tiền gốc. Cần kiểm tra giấy tờ và ghi nhận tiền thực tế. Hợp đồng cũ giữ nguyên điều khoản lúc ký.',
    terms: [
      choice('calculation', 'Cách tính lãi', { compound_0_3_v2: 'Lãi kép, không vượt tiền gốc' }),
      choice('cashFlowClock', 'Kỳ tính lãi', { elapsed_24h_periods: 'Mỗi 24 giờ thực tế, tách kỳ khi trả gốc' }),
      choice('legalMode', 'Pháp lý', { approved: 'Đã duyệt pháp lý, có căn cứ' }),
      choice('approvalType', 'Người duyệt', {
        owner_rate_0_3: 'Chủ cửa hàng: 0,3% mỗi ngày',
        owner_operational: 'Chủ cửa hàng: chạy nội bộ, không lãi',
      }),
      { key: 'legalReference', label: 'Căn cứ pháp lý', kind: 'text', min: 8, max: 1000 },
      rates('dailyRateBasisPoints', 'Lãi mỗi ngày', [30, 0]),
      choice('dayCount', 'Cách đếm ngày', { completed_days: 'Số ngày đã trọn' }),
      choice('rounding', 'Làm tròn lãi', ONE_NEAREST),
      range('whole', 'graceDays', 'Ân hạn trước khi xử lý tài sản (ngày)', 2, 2),
      choice('interestStopEvent', 'Ngừng tính lãi khi', { verified_repayment: 'Đã xác nhận nhận đủ tiền chuộc' }),
    ],
    start: {
      ...{ calculation: 'compound_0_3_v2', cashFlowClock: 'elapsed_24h_periods', legalMode: 'approved' },
      ...{ approvalType: 'owner_rate_0_3', dailyRateBasisPoints: 30, dayCount: 'completed_days', rounding: 'nearest' },
      ...{ graceDays: 2, interestStopEvent: 'verified_repayment' },
      legalReference: 'docs/business/pawn-rate-0-3-amendment-2026-10-28.md',
    },
  },
  marketplace: {
    title: 'Đối tác bán hàng',
    about:
      'Phí bán hàng cố định và thời gian chờ trước khi trả tiền cho đối tác. Tiền đảm bảo 10% là khoản riêng. Phí giao tính theo từng đối tác. Tiền đang tranh chấp được giữ lại.',
    terms: [
      rates('commissionBasisPoints', 'Phí bán hàng', [500, 600, 700, 800, 1000, 1200]),
      rates('guaranteeBasisPoints', 'Tiền đảm bảo của đối tác', [1000]),
      choice('guaranteeRounding', 'Làm tròn tiền đảm bảo', {
        ceil: 'Làm tròn lên',
        floor: 'Làm tròn xuống',
        ...ONE_NEAREST,
      }),
      range('whole', 'settlementDelayDays', 'Chờ trả tiền sau khi hoàn tất (ngày)', 0),
      choice('shippingAllocation', 'Phí giao', { per_seller_quote: 'Báo giá riêng cho từng người bán' }),
    ],
  },
  buyback: {
    title: 'Thu mua mô hình',
    about:
      'Cửa hàng kiểm định trước, khách nhận giá cuối rồi cửa hàng mới trả tiền. Chưa nhận COD chiều khách gửi hàng tới.',
    terms: [choice('inboundCod', 'COD khi khách gửi hàng tới', { not_supported: 'Chưa hỗ trợ' })],
  },
};

/** The value as somebody types it. */
export const typedOf = ({ kind }: ITerm, value: unknown): string => {
  if (kind === 'buybacks')
    return Object.entries(parseVoucherBuybacks(value) ?? {})
      .map(([sku, amount]) => `${sku} = ${amount}`)
      .join('\n');
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return kind === 'percent' ? String(Number(value) / 100).replace('.', ',') : String(value);
};

/** The value to approve; `null` when it is missing or out of its range. */
export const valueOf = (
  { kind, options, min = 0, max = Infinity }: ITerm,
  typed: string,
): Value | Readonly<Record<string, number>> | null => {
  const text = typed.trim();
  if (kind === 'buybacks') {
    const entries = new Map<string, number>();
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      const split = line.lastIndexOf('=');
      const sku = line.slice(0, split).trim();
      const price = line.slice(split + 1).trim();
      if (split < 1 || entries.has(sku) || !/^\d+$/.test(price)) return null;
      entries.set(sku, Number(price));
    }
    return parseVoucherBuybacks(Object.fromEntries(entries));
  }
  if (kind === 'choice') return options?.find(({ value }) => String(value) === text)?.value ?? null;
  if (kind === 'text') return text.length >= min && text.length <= max ? text : null;
  const pattern = kind === 'percent' ? /^\d{1,3}(?:[.,]\d{1,2})?$/ : /^\d{1,9}$/;
  if (!pattern.test(text)) return null;
  const value = kind === 'percent' ? Math.round(Number(text.replace(',', '.')) * 100) : Number(text);
  return value >= min && value <= max ? value : null;
};

const numberText = (kind: ITerm['kind'], value: number): string => {
  if (kind === 'percent') return percentText(value);
  return kind === 'money' ? formatVnd(value) : value.toLocaleString('vi-VN');
};

export const rangeText = ({ kind, min = 0, max }: ITerm): string => {
  if (kind === 'buybacks')
    return 'Mỗi SKU một dòng, ví dụ PG-01 = 5400000. Nhập số đồng nguyên dương, tối đa 2 tỷ đồng. Để trống nếu chưa thiết lập.';
  if (kind === 'choice') return 'Hãy chọn.';
  if (kind === 'text') return `Cần ít nhất ${min} ký tự.`;
  if (max === undefined) return `Từ ${numberText(kind, min)} trở lên.`;
  return min === max
    ? `Phải là ${numberText(kind, min)}.`
    : `Từ ${numberText(kind, min)} đến ${numberText(kind, max)}.`;
};

/** An approved value in words; one this page does not know shows as it was saved. */
export const shownOf = ({ kind, options }: ITerm, value: unknown): string => {
  if (kind === 'buybacks')
    return (
      Object.entries(parseVoucherBuybacks(value) ?? {})
        .map(([sku, amount]) => `${sku} · ${formatVnd(amount)}`)
        .join(', ') || 'Chưa thiết lập'
    );
  const option = options?.find((candidate) => candidate.value === value);
  if (option) return option.label;
  if (typeof value === 'number') return numberText(kind, value);
  return typeof value === 'string' ? value : '—';
};
