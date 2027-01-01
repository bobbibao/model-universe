import type { components, operations } from '@mu/api-client';
import type { StatusBadgeTone } from '@mu/ui';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

export type BuybackRow =
  operations['AdminBuybackController_list_v1']['responses'][200]['content']['application/json'][number];
export type Buyback = components['schemas']['BuybackForAdmin'];
export type BuybackStatus = BuybackRow['status'];
export type BuybackIssue = BuybackRow['declaredIssues'][number];
export type BuybackIssueType = BuybackIssue['type'];
export type BuybackConditionCase = NonNullable<Buyback['conditionCase']>;
export type BuybackConditionCaseStatus = NonNullable<Buyback['conditionCaseStatus']>;
type BuybackReview = NonNullable<Buyback['review']>;
export type ListingCheck = keyof BuybackReview['checks'];
export type ModelFamily =
  operations['ConditionsController_searchFamilies_v1']['responses'][200]['content']['application/json'][number];

export const BUYBACK_STATUS_LABELS: Readonly<Record<BuybackStatus, string>> = {
  submitted: 'Mới gửi',
  need_more_evidence: 'Cần bổ sung ảnh/video',
  quoted: 'Đã báo giá sơ bộ',
  awaiting_item: 'Khách đã gửi, chờ nhận hàng',
  inspecting: 'Đang kiểm hàng',
  reinspection_requested: 'Khách yêu cầu kiểm lại',
  awaiting_acceptance: 'Chờ khách quyết định giá cuối',
  awaiting_payout: 'Chờ thanh toán / bàn giao',
  returning: 'Đang hoàn trả',
  completed: 'Đã hoàn tất',
  cancelled: 'Đã hủy',
};

export const BUYBACK_STATUS_LOOKS: Readonly<Record<BuybackStatus, StatusBadgeTone>> = {
  submitted: 'info',
  need_more_evidence: 'warning',
  quoted: 'info',
  awaiting_item: 'warning',
  inspecting: 'warning',
  reinspection_requested: 'danger',
  awaiting_acceptance: 'info',
  awaiting_payout: 'warning',
  returning: 'warning',
  completed: 'success',
  cancelled: 'neutral',
};

export const BUYBACK_NEXT_STEPS: Readonly<Record<BuybackStatus, string>> = {
  submitted:
    'Xem ảnh và tình trạng khách khai, duyệt tổ hợp tình trạng nếu cần, rồi gửi giá sơ bộ hoặc yêu cầu thêm ảnh.',
  need_more_evidence: 'Đang chờ khách gửi thêm ảnh hoặc video. Có thể gửi giá sơ bộ ngay nếu đã đủ thông tin.',
  quoted: 'Đã gửi giá sơ bộ, đang chờ khách gửi mô hình về cửa hàng. Có thể sửa giá sơ bộ nếu cần.',
  awaiting_item: 'Khách đã gửi mô hình. Khi nhận được kiện, kiểm tra đúng mô hình rồi xác nhận để bắt đầu kiểm định.',
  inspecting: 'Quay video mở hộp, kiểm tra hiện vật, tải lên rồi gửi giá chốt.',
  reinspection_requested: 'Khách yêu cầu kiểm tra lại. Xem ghi chú của khách, kiểm tra lại rồi gửi giá chốt mới.',
  awaiting_acceptance: 'Đã gửi giá chốt, đang chờ khách đồng ý. Có thể sửa giá chốt nếu cần.',
  awaiting_payout: 'Khách đã đồng ý giá chốt. Chuyển tiền hoặc xác nhận chênh lệch rồi ghi lại mã giao dịch.',
  returning: 'Khách không đồng ý giá. Gửi điều kiện hoàn trả, sau khi khách đồng ý thì gửi trả mô hình.',
  completed: 'Đã thanh toán. Kiểm tra chất lượng và nhập kho để đăng bán.',
  cancelled: 'Yêu cầu đã đóng, không cần thao tác thêm.',
};

export const CONDITION_CASE_STATUS_LABELS: Readonly<Record<BuybackConditionCaseStatus, string>> = {
  pending: 'Chờ duyệt tổ hợp & giá S',
  resolved: 'Đã duyệt tổ hợp & giá S',
  needs_evidence: 'Đang chờ khách bổ sung ảnh cho tổ hợp',
  rejected: 'Đã từ chối tổ hợp',
};

export const CONDITION_CASE_STATUS_LOOKS: Readonly<Record<BuybackConditionCaseStatus, StatusBadgeTone>> = {
  pending: 'warning',
  resolved: 'success',
  needs_evidence: 'warning',
  rejected: 'danger',
};

export const ASSEMBLY_STATE_LABELS: Readonly<Record<Buyback['asset']['assemblyState'], string>> = {
  unassembled: 'Chưa lắp (nguyên runner)',
  partially_assembled: 'Lắp dở',
  assembled: 'Đã lắp hoàn chỉnh',
  painted: 'Đã sơn / custom',
};

export const ISSUE_TYPE_LABELS: Readonly<Record<BuybackIssueType, string>> = {
  missing_box: 'Thiếu hộp gốc',
  damaged_box: 'Hộp hư hỏng',
  broken_part: 'Gãy part (mỗi part)',
  cracked_part: 'Nứt part (mỗi part)',
  missing_accessory: 'Thiếu phụ kiện (mỗi món)',
  poor_assembly: 'Lắp ráp xấu (cả mô hình)',
  glue_mark: 'Dính keo (mỗi vị trí)',
  loose_joint: 'Lỏng/hỏng khớp (mỗi khớp)',
  scratch_area: 'Trầy xước (mỗi khu vực)',
  missing_decal: 'Mất decal (mỗi mục)',
  missing_detail: 'Thiếu chi tiết nhỏ (mỗi chi tiết)',
  other: 'Lỗi khác (mỗi lỗi)',
};

export const ISSUE_TYPES = Object.keys(ISSUE_TYPE_LABELS) as readonly BuybackIssueType[];

export const MANUAL_REVIEW_LABELS: Readonly<
  Record<NonNullable<NonNullable<Buyback['estimate']>['manualReview']>, string>
> = {
  no_reference_price: 'Chưa khớp mô hình trong danh mục: quản trị viên định giá.',
  reference_not_approved: 'Giá bán mục tiêu S của mô hình chưa được quản trị viên duyệt: quản trị viên định giá.',
  price_too_low:
    'Giá bán thực từ 100.000đ trở xuống hoặc giá thu tối thiểu không thấp hơn giá bán: quản trị viên định giá.',
  issues_declared: 'Có lỗi hoặc thiếu phụ kiện: quản trị viên xem và báo giá riêng, không trừ tự động.',
  above_tier_table: 'Giá tham chiếu vượt ngưỡng bảng tự động: cửa hàng thẩm định riêng.',
  zero_estimate: 'Khoản trừ lớn hơn giá thu cơ bản: cửa hàng xem xét riêng.',
  serious_damage: 'Hư hỏng nghiêm trọng: quản trị viên kiểm tra và báo giá riêng.',
};

export const LISTING_CHECKS: readonly ListingCheck[] = [
  'QC01',
  'QC02',
  'QC03',
  'QC04',
  'QC05',
  'QC06',
  'QC07',
  'QC08',
  'QC09',
  'QC10',
  'QC11',
  'QC12',
  'QC13',
  'QC14',
  'QC15',
  'QC16',
];

export const SYSTEM_QC_CHECKS: ReadonlySet<ListingCheck> = new Set([
  'QC01',
  'QC02',
  'QC06',
  'QC07',
  'QC08',
  'QC10',
  'QC16',
]);

export const LISTING_CHECK_LABELS: Readonly<Record<ListingCheck, string>> = {
  QC01: 'Đã nhận hàng vật lý có chứng cứ, không chỉ có mã vận đơn.',
  QC02: 'Đã kiểm hàng bằng video/ảnh thật của đúng chiếc này (ảnh mẫu chỉ để tham khảo).',
  QC03: 'Đúng SKU, hãng, mã kit, biến thể, màu, tỉ lệ và mã chiếc/lô; nghi giả mạo thì cách ly.',
  QC04: 'Đã kiểm phụ kiện, hộp, part, khớp, sơn/custom, lỗi và mức độ nguyên bản; mô tả công khai trung thực.',
  QC05: 'Khách có quyền bán/đổi, nguồn gốc và chứng từ hợp lệ; không phải hàng đang cầm, chưa giải chấp hay tranh chấp.',
  QC06: 'Quản trị viên đã xác nhận giá thu cuối và khách đã chấp nhận (im lặng không phải đồng ý).',
  QC07: 'Đã thanh toán/đối soát giao dịch thu mua hoặc đổi hàng có chứng từ, không thanh toán trùng.',
  QC08: 'Đúng một chiếc, chưa từng nhập hay đăng trùng.',
  QC09: 'Giá vốn H đã xác nhận bằng phiếu nhập/chi trả; phí sửa, đóng gói, vận chuyển có chứng từ; không ghi đè vốn cũ.',
  QC10: 'Giá bán mục tiêu S > 0 đã được quản trị viên duyệt.',
  QC11: 'Giá niêm yết R là giá THẬT có nguồn, hoặc bán đúng S khi chưa có R; không lấy S/0,9 để tạo giảm giá ảo.',
  QC12: 'Đã kiểm lợi nhuận sau mã ưu đãi, hạng, quà, phí giao và dự phòng điểm; thiếu dữ liệu thì không duyệt.',
  QC13: 'Tồn thực khả dụng, giữ hàng chống bán trùng, quyền sở hữu của cửa hàng đã xác nhận.',
  QC14: 'Đã đo khối lượng/kích thước kiện hàng khi cần (số mặc định theo tỉ lệ chỉ là ước tính).',
  QC15: 'Ảnh, tên và mô tả không lộ số điện thoại, hóa đơn, địa chỉ, giá vốn hay thông tin khách.',
  QC16: 'Người duyệt, thời điểm và lý do/bằng chứng ngoại lệ được lưu để hậu kiểm.',
};

export const TRADE_QUOTE_STATUS_LABELS: Readonly<Record<NonNullable<Buyback['tradeQuote']>['status'], string>> = {
  incomplete: 'Báo giá chưa đủ: chờ giá thu cuối.',
  ready: 'Báo giá đầy đủ, chờ khách chấp nhận.',
  accepted: 'Khách đã chấp nhận báo giá này.',
  settled: 'Đã thanh toán chênh lệch và bàn giao món đổi.',
};

export const REVIEW_VOID_LABELS: Readonly<Record<string, string>> = {
  superseded: 'Lần kiểm duyệt này đã được thay bằng lần mới.',
  listing_changed: 'Kiểm duyệt hết hiệu lực: ảnh, giá, SKU hoặc tình trạng đã đổi sau khi duyệt. Cần duyệt lại.',
};

export const EVENT_LABELS: Readonly<Record<string, string>> = {
  submitted: 'Khách gửi yêu cầu',
  request_evidence: 'Cửa hàng yêu cầu bổ sung ảnh/video',
  add_evidence: 'Khách bổ sung ảnh/video',
  condition_case_resolved: 'Duyệt tổ hợp tình trạng và giá S',
  condition_case_needs_evidence: 'Yêu cầu bổ sung ảnh cho tổ hợp tình trạng',
  condition_case_rejected: 'Từ chối tổ hợp tình trạng',
  preliminary_offer: 'Gửi giá sơ bộ',
  send_item: 'Khách gửi mô hình về cửa hàng',
  received: 'Cửa hàng xác nhận đã nhận mô hình',
  final_offer: 'Gửi giá chốt sau kiểm hàng',
  request_review: 'Khách yêu cầu kiểm tra lại',
  approve_trade_refund: 'Duyệt khoản cửa hàng trả lại khi đổi hàng',
  accept: 'Khách đồng ý giá chốt',
  reject: 'Khách từ chối giá chốt',
  payout: 'Ghi nhận thanh toán / tất toán đổi hàng',
  return_offer: 'Gửi điều kiện hoàn trả',
  accept_return: 'Khách đồng ý hoàn trả',
  return_dispatched: 'Cửa hàng đã gửi trả mô hình',
  intake: 'Nhập kho thành tin nháp',
  qc_passed: 'Kiểm duyệt trước đăng bán: đạt',
  qc_failed: 'Kiểm duyệt trước đăng bán: chưa đạt',
  published: 'Đăng bán trên cửa hàng',
  cancel: 'Hủy yêu cầu',
};

export const EDITABLE_CASE_STATUSES: ReadonlySet<BuybackStatus> = new Set([
  'submitted',
  'need_more_evidence',
  'quoted',
  'awaiting_item',
  'inspecting',
  'reinspection_requested',
]);

export const isConditionCasePending = ({
  conditionCase,
  conditionCaseStatus,
}: Pick<Buyback, 'conditionCase' | 'conditionCaseStatus'>): boolean =>
  conditionCase !== null && conditionCaseStatus !== 'resolved';

export const loadBuybacks = async (): Promise<readonly BuybackRow[]> =>
  bodyOf(await shopApi.GET('/api/v1/admin/buyback'));

export const loadBuyback = async (requestId: number): Promise<Buyback> =>
  bodyOf(await shopApi.GET('/api/v1/admin/buyback/{requestId}', { params: { path: { requestId } } }));
