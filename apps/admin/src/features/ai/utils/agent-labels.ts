import type { IBadgeProps } from '@mu/ui';
import type { ProposalOutcome, ProposalStage, RiskTier, Verdict } from './proposal';

type Tone = NonNullable<IBadgeProps['tone']>;
interface ILabel {
  readonly label: string;
  readonly tone: Tone;
}

// What the agent writes itself (titles, summaries, causes) is in Vietnamese already and shown as it is.

export const STAGES: Readonly<Record<ProposalStage, ILabel>> = {
  new: { label: 'Mới phát hiện', tone: 'brand' },
  investigating: { label: 'Đang phân tích', tone: 'brand' },
  reviewing: { label: 'Chờ duyệt', tone: 'warning' },
  acting: { label: 'Đang thực hiện', tone: 'brand' },
  measuring: { label: 'Đang đo lường', tone: 'info' },
  learning: { label: 'Đang rút kinh nghiệm', tone: 'brand' },
  closed: { label: 'Đã đóng', tone: 'success' },
};

export const OUTCOMES: Readonly<Record<ProposalOutcome, string>> = {
  measured: 'Đã đo lường',
  rejected: 'Bị từ chối',
  expired: 'Hết hạn duyệt',
  failed: 'Thực hiện lỗi, đã hoàn tác',
  blocked: 'Bị chặn bởi giới hạn',
  no_viable_option: 'Không có phương án khả thi',
  shadow: 'Chế độ quan sát (không thực hiện)',
  do_nothing: 'Giữ nguyên hiện trạng',
};

const SEVERITIES: Readonly<Record<string, ILabel>> = {
  low: { label: 'Thấp', tone: 'neutral' },
  medium: { label: 'Trung bình', tone: 'info' },
  high: { label: 'Cao', tone: 'warning' },
  critical: { label: 'Nghiêm trọng', tone: 'danger' },
};

export const severityOf = (severity: string | undefined): ILabel =>
  SEVERITIES[severity ?? ''] ?? { label: severity ?? '—', tone: 'neutral' };

export const TIERS: Readonly<Record<RiskTier, ILabel>> = {
  protective: { label: 'Bảo vệ', tone: 'success' },
  low: { label: 'Rủi ro thấp', tone: 'success' },
  medium: { label: 'Rủi ro trung bình', tone: 'warning' },
  high: { label: 'Rủi ro cao', tone: 'danger' },
  blocked: { label: 'Bị chặn', tone: 'neutral' },
};

export const VERDICTS: Readonly<Record<Verdict, string>> = {
  success: 'Thành công',
  positive: 'Tích cực',
  inconclusive: 'Chưa rõ ràng',
  negative: 'Tiêu cực',
};

const KINDS: Readonly<Record<string, string>> = {
  dead_stock: 'Hàng tồn lâu',
  high_returns: 'Tỷ lệ đổi trả cao',
  revenue_gap: 'Doanh thu chậm so với mục tiêu',
  overstock: 'Tồn kho cao',
  rising_demand: 'Nhu cầu tăng',
  competitor_undercut: 'Đối thủ bán rẻ hơn',
  competitor_campaign: 'Đối thủ chạy khuyến mãi',
  trend_spike: 'Xu hướng tìm kiếm tăng',
  seasonal_event: 'Sắp đến dịp mua sắm',
  content_cadence: 'Lâu chưa đăng bài',
  new_arrivals: 'Hàng mới về',
  campaign_scaling: 'Quảng cáo đang hiệu quả',
  bidding_upgrade: 'Tối ưu quảng cáo theo đơn hàng',
  weekly_plan: 'Kế hoạch tuần',
  incident_review: 'Xem lại sự cố',
};

export const kindLabel = (kind: string | undefined): string => KINDS[kind ?? ''] ?? kind ?? '—';

/** By the start of the address in the Agent API. */
const WRITES: readonly (readonly [string, string])[] = [
  ['pricing/discounts', 'Giảm giá sản phẩm'],
  ['promotions/coupons', 'Tạo mã giảm giá'],
  ['promotions/', 'Kết thúc khuyến mãi'],
  ['inventory/adjustments', 'Đổi trạng thái kho'],
  ['channels/switch', 'Chuyển kênh bán'],
  ['tasks', 'Giao việc cho nhân viên'],
  ['sop/checklists', 'Cập nhật quy trình'],
  ['marketing/campaigns', 'Tạo chiến dịch'],
  ['marketing/posts', 'Đăng bài'],
  ['marketing/ads', 'Quảng cáo'],
  ['marketing/metrics', 'Cập nhật số liệu quảng cáo'],
  ['marketing/outcomes', 'Ghi kết quả chiến dịch'],
  ['market/observations', 'Ghi dữ liệu thị trường'],
  ['notifications/admins', 'Thông báo cho quản trị viên'],
];
export const writeLabel = (endpoint: string): string =>
  WRITES.find(([start]) => endpoint.startsWith(start))?.[1] ?? endpoint;

const ROLES: Readonly<Record<string, string>> = {
  merchandiser: 'Trưng bày & bán hàng',
  warehouse: 'Kho',
  logistics: 'Vận chuyển',
};

export const roleLabel = (role: string): string => ROLES[role] ?? role;
