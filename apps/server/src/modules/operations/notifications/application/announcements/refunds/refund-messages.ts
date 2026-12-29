import { transferMemo } from '@mu/domain';
import { renderNotice } from '../notice-email.js';
import { vndText } from '#common/domain/vnd-text.js';
import type { IAlert, ICustomerNotice } from '../../notices/notices.service.js';
import type { IRefundFacts } from './refund-facts.js';

const PURPOSES: Readonly<Record<IRefundFacts['purpose'], string>> = {
  purchase_refund: 'đơn hàng',
  hold_refund: 'giữ hàng',
  pawn_credit_refund: 'cầm cố',
  pawn_disposal_surplus: 'tiền dư thanh lý cầm cố',
};
const STATUSES = {
  requested: 'Đã nhận yêu cầu hoàn tiền',
  approved: 'Đã duyệt, chờ chuyển tiền',
  completed: 'Đã chuyển tiền hoàn thành công',
  rejected: 'Yêu cầu hoàn tiền đã bị từ chối',
  // payOS refused the payout, but the shop still owes the money: not a rejection.
  payout_failed: 'Chuyển tiền hoàn chưa thành công, shop sẽ chuyển lại',
} as const;
const DETAIL_LENGTH = 300;

export const refundNotice = (facts: IRefundFacts, status: keyof typeof STATUSES, shopUrl: string): ICustomerNotice => {
  const { refundId, purpose, entityId, amountVnd, sourceAccount } = facts;
  const text = STATUSES[status];
  const isFailed = status === 'payout_failed';
  const title = `${text} · #${refundId}`;
  const section = purpose === 'purchase_refund' ? 'orders' : 'inbox';
  const html = renderNotice(
    {
      badge: 'Hoàn tiền & Đối soát',
      title,
      subtitle: `Cập nhật trạng thái đối soát và hoàn tiền cho yêu cầu #${refundId}.`,
      message: [`Yêu cầu hoàn tiền #${refundId} của bạn hiện có trạng thái mới: ${text}.`],
      details: [
        { label: 'Mã yêu cầu', value: `#${refundId}`, isHighlighted: true },
        { label: 'Trạng thái', value: text },
        { label: 'Số tiền xử lý', value: vndText(amountVnd), isHighlighted: true },
        ...(sourceAccount === null
          ? []
          : [{ label: 'Hoàn về tài khoản', value: `${sourceAccount} (tài khoản đã thanh toán)` }]),
      ],
      action: { text: 'Xem chi tiết', url: `${shopUrl}/vi/user-profile?section=${section}` },
    },
    shopUrl,
  );
  return {
    customerUserId: facts.customerUserId,
    kind: 'refund_update',
    entityId: refundId,
    dedupeKey: `money:${refundId}:${status}`,
    details: {
      status: isFailed ? 'rejected' : status,
      description: text,
      ...(isFailed && { payoutFailed: true }),
      amountVnd,
      purpose,
      targetId: entityId,
      ...(purpose === 'purchase_refund' && { orderCode: transferMemo(entityId) }),
    },
    email: { subject: title, html },
  };
};

const aboutOrder = ({ purpose, entityId }: IRefundFacts) => ({
  kind: 'refund_due' as const,
  orderId: purpose === 'purchase_refund' ? entityId : null,
  page: 'finance',
});

export const refundRequestedAlert = (facts: IRefundFacts): IAlert => {
  const { refundId, amountVnd, purpose, entityId } = facts;
  return {
    ...aboutOrder(facts),
    dedupeKey: `money:${refundId}:requested`,
    title: 'Khách đã gửi tài khoản nhận hoàn',
    lines: [
      `Yêu cầu hoàn #${refundId}: ${vndText(amountVnd)} (${PURPOSES[purpose]} #${entityId}).`,
      'Vào Tài chính → Hoàn tiền để duyệt; người duyệt khác người lập yêu cầu.',
    ],
  };
};

interface IRefundProblem {
  readonly problem: 'payout_failed' | 'payout_unconfirmed' | 'returned_to_review';
  readonly detail: string;
}

export const refundProblemAlert = (
  facts: IRefundFacts,
  { problem, detail }: IRefundProblem,
  eventId: string,
): IAlert => {
  const about = `Lệnh hoàn #${facts.refundId} (${vndText(facts.amountVnd)})`;
  const why = detail.slice(0, DETAIL_LENGTH);
  const said = {
    payout_failed: {
      title: 'Lệnh hoàn tiền payOS thất bại',
      lines: [
        `${about} bị payOS từ chối (${why}).`,
        'Kiểm tra số dư tài khoản Chi hộ và tài khoản nhận, rồi tạo lại lệnh hoàn ở Tài chính → Hoàn tiền.',
      ],
    },
    payout_unconfirmed: {
      title: 'Lệnh hoàn tiền payOS chưa được xác nhận',
      lines: [
        `${about} đã gửi nhưng payOS chưa xác nhận: ${why}`,
        'Vào Tài chính → Hoàn tiền, bấm "Kiểm tra payOS" hoặc "Gửi lại cùng mã payOS" (không tạo lệnh mới).',
      ],
    },
    returned_to_review: {
      title: 'Lệnh hoàn tiền tự động cần duyệt tay',
      lines: [`${about} không được gửi tự động: ${why}`, 'Vào Tài chính → Hoàn tiền để duyệt và gửi.'],
    },
  }[problem];
  // The same refund can come back for review more than once.
  return { ...aboutOrder(facts), ...said, dedupeKey: `money:${facts.refundId}:${problem}:${eventId}` };
};
