import type { operations } from '@mu/api-client';
import type { StatusKey } from '@mu/ui';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type JsonOf<TName extends keyof operations> = operations[TName] extends {
  responses: { 200: { content: { 'application/json': infer TBody } } };
}
  ? TBody
  : never;

export type ReturnCase = JsonOf<'AdminReturnController_get_v1'>;
export type ReturnRow = JsonOf<'AdminReturnController_list_v1'>['items'][number];
export type ReturnStatus = ReturnCase['status'];
export type ReturnStage = ReturnCase['stage'];
export type ReturnTurn = NonNullable<
  NonNullable<operations['AdminReturnController_list_v1']['parameters']['query']>['turn']
>;
export type ReturnLine = ReturnCase['lines'][number];
export type ReceivedCondition = NonNullable<ReturnLine['condition']>;
export type Terms = NonNullable<ReturnCase['resolutionTerms']>;

export const loadReturn = async (returnId: number): Promise<ReturnCase> =>
  bodyOf(await shopApi.GET('/api/v1/admin/returns/{returnId}', { params: { path: { returnId } } }));

export const STATUS_LABELS: Readonly<Record<ReturnStatus, string>> = {
  REQUESTED: 'Chờ kiểm tra',
  RECEIVED: 'Đã nhận hàng',
  REJECTED: 'Từ chối',
};

/** What has to happen next, in the words of the shop. */
export const STAGE_LABELS: Readonly<Record<ReturnStage, string>> = {
  waiting: 'Chờ xác nhận',
  evidence: 'Chờ khách gửi thêm bằng chứng',
  confirmed: 'Đã xác nhận, chờ đưa phương án',
  offered: 'Chờ khách đồng ý',
  revise: 'Khách yêu cầu phương án mới',
  accepted: 'Khách đã đồng ý, chờ thực hiện',
  resolved: 'Đã hoàn tất',
  rejected: 'Từ chối',
};
export const STAGE_LOOKS: Readonly<Record<ReturnStage, StatusKey>> = {
  waiting: 'warning',
  evidence: 'info',
  confirmed: 'warning',
  offered: 'info',
  revise: 'warning',
  accepted: 'warning',
  resolved: 'settled',
  rejected: 'danger',
};
/** Whose turn it is. */
export const TURN_LABELS: Readonly<Record<ReturnTurn, string>> = {
  shop: 'Cần shop xử lý',
  customer: 'Đang chờ khách',
  nobody: 'Đã xong',
};
/** `KN12` once the shop confirmed it; before, only the number of the request. */
export const caseName = ({ id, code }: Pick<ReturnCase, 'id' | 'code'>): string => code ?? `#${id}`;

/** In the words of the shop: an offer waits for the customer. */
export const RESOLUTION_LABELS: Readonly<Record<NonNullable<ReturnCase['resolutionStatus']>, string>> = {
  pending: 'Chưa có phương án',
  offered: 'Chờ khách đồng ý',
  accepted: 'Khách đã đồng ý, chờ thực hiện',
  rejected: 'Khách yêu cầu phương án mới',
  resolved: 'Đã hoàn tất',
};
export const REASON_LABELS: Readonly<Record<ReturnLine['reason'], string>> = {
  defective: 'Mô hình lỗi',
  not_as_described: 'Khác đáng kể so với mô tả',
  changed_mind: 'Đổi ý',
  other: 'Lý do khác',
  wrong_item: 'Sai mô hình hoặc phiên bản',
  missing_accessories: 'Thiếu phụ kiện đã cam kết',
  undisclosed_defect: 'Lỗi chưa được công bố',
  shipping_damage: 'Hư hỏng khi vận chuyển',
};
export const CONDITION_LABELS: Readonly<Record<ReceivedCondition, string>> = {
  new: 'Mới, nguyên hộp',
  open_box: 'Đã mở hộp, có thể bán',
  damaged: 'Hư hỏng',
};
export const OUTCOME_LABELS: Readonly<Record<Terms['outcome'], string>> = {
  parts: 'Bổ sung phụ kiện',
  exchange: 'Đổi mô hình',
  repair: 'Sửa chữa',
  partial_refund: 'Hoàn tiền một phần',
  full_refund: 'Hoàn toàn bộ tiền hàng của đơn',
  compensation: 'Bồi hoàn bằng tiền theo thỏa thuận',
};
