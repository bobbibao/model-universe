import type { components, operations } from '@mu/api-client';
import type { StatusBadgeTone } from '@mu/ui';
import { bodyOf } from '../../lib/api-answer';
import { shopApi } from '../../lib/shop-api';

export type PawnRow =
  operations['AdminPawnController_list_v1']['responses'][200]['content']['application/json'][number];
export type Pawn = components['schemas']['PawnForAdmin'];
export type PawnStatus = PawnRow['status'];
export type PawnConditionCase = NonNullable<Pawn['conditionCase']>;
export type PawnConditionCaseStatus = NonNullable<Pawn['conditionCaseStatus']>;
export type PawnPaymentKind = Pawn['payments'][number]['kind'];
export type PawnRefundStatus = Pawn['refunds'][number]['status'];
export type PawnDisposalEntryKind = NonNullable<Pawn['disposal']>['entries'][number]['kind'];
export type ModelFamily =
  operations['ConditionsController_searchFamilies_v1']['responses'][200]['content']['application/json'][number];

export const PAWN_STATUS_LABELS: Readonly<Record<PawnStatus, string>> = {
  submitted: 'Mới gửi',
  quoted: 'Đã gửi điều khoản',
  accepted: 'Khách đã đồng ý',
  contract_confirmed: 'Đã xác nhận hợp đồng',
  in_custody: 'Đang lưu giữ, chờ giải ngân',
  active: 'Đang hiệu lực',
  DUE_GRACE: 'Trong thời gian ân hạn',
  OVERDUE_REVIEW: 'Quá hạn, chờ xem xét',
  repaid: 'Đã trả đủ, chờ trả hàng',
  returned: 'Đã hoàn trả tài sản',
  disposed: 'Đã thanh lý',
  cancelled: 'Đã hủy',
};

export const PAWN_STATUS_LOOKS: Readonly<Record<PawnStatus, StatusBadgeTone>> = {
  submitted: 'info',
  quoted: 'info',
  accepted: 'info',
  contract_confirmed: 'info',
  in_custody: 'warning',
  active: 'success',
  DUE_GRACE: 'warning',
  OVERDUE_REVIEW: 'danger',
  repaid: 'success',
  returned: 'neutral',
  disposed: 'danger',
  cancelled: 'neutral',
};

export const CONDITION_CASE_STATUS_LABELS: Readonly<Record<PawnConditionCaseStatus, string>> = {
  pending: 'Chờ duyệt tổ hợp & giá S',
  resolved: 'Đã duyệt tổ hợp & giá S',
  needs_evidence: 'Đang chờ khách bổ sung ảnh cho tổ hợp',
  rejected: 'Đã từ chối tổ hợp',
};

export const CONDITION_CASE_STATUS_LOOKS: Readonly<Record<PawnConditionCaseStatus, StatusBadgeTone>> = {
  pending: 'warning',
  resolved: 'success',
  needs_evidence: 'warning',
  rejected: 'danger',
};

export const ASSEMBLY_STATE_LABELS: Readonly<Record<Pawn['asset']['assemblyState'], string>> = {
  unassembled: 'Chưa lắp (nguyên runner)',
  partially_assembled: 'Lắp dở',
  assembled: 'Đã lắp hoàn chỉnh',
  painted: 'Đã sơn / custom',
};

export const PAYMENT_KIND_LABELS: Readonly<Record<PawnPaymentKind, string>> = {
  disbursement: 'Giải ngân',
  redemption: 'Thanh toán chuộc',
  extension_credit: 'Credit gia hạn đã nhận',
  credit_refund: 'Hoàn credit dư',
};

export const REFUND_STATUS_LABELS: Readonly<Record<PawnRefundStatus, string>> = {
  requested: 'Chờ duyệt',
  approved: 'Đã duyệt',
  completed: 'Đã hoàn tất',
  rejected: 'Từ chối',
  reconciliation: 'Cần đối soát',
};

export const DISPOSAL_ENTRY_LABELS: Readonly<Record<PawnDisposalEntryKind, string>> = {
  sale: 'Đã đối soát tiền bán xác nhận',
  sale_revision: 'Đã chấp thuận điều chỉnh khoản thu',
  repayment: 'Đã xác nhận trả dư nợ',
  surplus: 'Đã xác nhận trả tiền dư',
};

export const DAY_COUNT_LABELS: Readonly<Record<NonNullable<Pawn['terms']>['policy']['dayCount'], string>> = {
  started_days: 'Tính tròn ngày bắt đầu',
  completed_days: 'Tính theo ngày đủ 24 giờ',
};

export const ROUNDING_LABELS: Readonly<Record<NonNullable<Pawn['terms']>['policy']['rounding'], string>> = {
  ceil: 'Làm tròn lên',
  floor: 'Làm tròn xuống',
  nearest: 'Làm tròn gần nhất',
};

export const INTEREST_STOP_LABELS: Readonly<Record<NonNullable<Pawn['terms']>['policy']['interestStopEvent'], string>> =
  {
    verified_repayment: 'Dừng lãi khi xác nhận trả đủ',
    asset_handback: 'Dừng lãi khi hoàn trả tài sản',
  };

export const EVENT_LABELS: Readonly<Record<string, string>> = {
  submitted: 'Khách gửi yêu cầu cầm cố',
  condition_case_approved: 'Duyệt tổ hợp tình trạng & giá S',
  condition_case_evidence_requested: 'Yêu cầu thêm ảnh tổ hợp tình trạng',
  condition_case_rejected: 'Từ chối tổ hợp tình trạng',
  quoted: 'Gửi điều khoản cầm cố',
  accepted: 'Khách đồng ý điều khoản',
  contract_attached: 'Khách tải bản chụp hợp đồng đã ký',
  contract_confirmed: 'Xác nhận hợp đồng hai bên đã ký',
  documents_verified: 'Xác minh giấy tờ & quyền sở hữu',
  asset_received: 'Nhận và lưu giữ tài sản',
  disbursement: 'Ghi nhận giải ngân',
  extension_requested: 'Khách yêu cầu gia hạn',
  extension_credit: 'Ghi nhận credit gia hạn',
  extension_approved: 'Chấp nhận gia hạn',
  extension_rejected: 'Từ chối gia hạn',
  redemption: 'Ghi nhận thanh toán chuộc',
  handback: 'Hoàn trả tài sản cho khách',
  dispute_marked: 'Ghi nhận tranh chấp',
  dispute_resolved: 'Giải quyết tranh chấp',
  notice_recorded: 'Ghi nhận thông báo hợp lệ',
  compliance_disposal_approved: 'Pháp chế duyệt xử lý quá hạn',
  finance_disposal_approved: 'Tài chính duyệt đối soát quá hạn',
  disposed: 'Chuyển sang trạng thái thanh lý',
  title_transferred: 'Xác nhận chuyển quyền sở hữu',
  intake: 'Nhập kho (tin nháp)',
  published: 'Đăng bán sản phẩm',
  disposal_offered: 'Lập phụ lục đối soát sau thanh lý',
  disposal_accepted: 'Khách ký phụ lục thanh lý',
  disposal_withdrawn: 'Rút phụ lục thanh lý',
  disposal_executed: 'Thực hiện đối soát tiền bán',
  disposal_repayment: 'Ghi nhận trả dư nợ sau thanh lý',
  cancelled: 'Hủy hợp đồng',
};

export const isConditionCasePending = ({
  conditionCase,
  conditionCaseStatus,
}: Pick<Pawn, 'conditionCase' | 'conditionCaseStatus'>): boolean =>
  conditionCase !== null && conditionCaseStatus !== 'resolved';

export const loadPawns = async (): Promise<readonly PawnRow[]> => bodyOf(await shopApi.GET('/api/v1/admin/pawn'));

export const loadPawn = async (contractId: number): Promise<Pawn> =>
  bodyOf(await shopApi.GET('/api/v1/admin/pawn/{contractId}', { params: { path: { contractId } } }));
