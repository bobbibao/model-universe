import type { z } from 'zod';
import { complaintCode, EVIDENCE_HOURS, transferMemo } from '@mu/domain';
import type {
  complaintConfirmedEvent,
  evidenceAddedEvent,
  evidenceRequestedEvent,
  returnReceivedEvent,
  returnRejectedEvent,
  returnRequestedEvent,
  supportAnsweredEvent,
  supportOfferedEvent,
} from '#events/returns.events.js';
import type { IAlert, ICustomerNotice } from '../../notices/notices.service.js';
import { vndText } from '#common/domain/vnd-text.js';
import { HOTLINE, timeText } from '../orders/order-messages.js';
import { serviceNotice } from '../service-notice.js';

interface IReturnRef {
  readonly returnId: number;
  readonly orderId: number;
  readonly customerUserId: number;
}
type Offer = z.infer<typeof supportOfferedEvent.schema>;

const REASONS: Readonly<Record<string, string>> = {
  defective: 'mô hình lỗi',
  not_as_described: 'khác đáng kể so với mô tả',
  changed_mind: 'đổi ý',
  wrong_item: 'sai mô hình hoặc phiên bản',
  missing_accessories: 'thiếu phụ kiện đã cam kết',
  undisclosed_defect: 'lỗi chưa được công bố',
  shipping_damage: 'hư hỏng khi vận chuyển',
  other: 'lý do khác',
};
const OUTCOMES: Readonly<Record<Offer['outcome'], string>> = {
  parts: 'Bổ sung phụ kiện',
  exchange: 'Đổi mô hình',
  repair: 'Sửa chữa',
  partial_refund: 'Hoàn tiền một phần',
  full_refund: 'Hoàn toàn bộ tiền hàng của đơn',
  compensation: 'Bồi hoàn bằng tiền theo thỏa thuận',
};
const page = { path: '/vi/user-profile?section=orders', linkText: 'Xem đơn hàng' };
const orderRow = ({ orderId }: IReturnRef) => ({
  label: 'Đơn hàng',
  value: `#${transferMemo(orderId)}`,
  isHighlighted: true,
});
/** Before the shop confirms, there is no code. */
const requestRows = (about: IReturnRef) => [orderRow(about), { label: 'Yêu cầu', value: `#${about.returnId}` }];
/** Goods and offers come only after the shop confirmed. */
const rowsOf = (about: IReturnRef) => [
  orderRow(about),
  { label: 'Mã khiếu nại', value: complaintCode(about.returnId) },
];
const party = ({ customerUserId, orderId }: IReturnRef) => ({ customerUserId, entityId: orderId });

export const returnRequestedAlert = (requested: z.infer<typeof returnRequestedEvent.schema>): IAlert => ({
  kind: 'return_requested',
  orderId: requested.orderId,
  dedupeKey: `return:${requested.returnId}:requested`,
  title: `Khiếu nại mới · đơn #${transferMemo(requested.orderId)}`,
  lines: [
    ...requested.items.map(
      ({ productName, quantity, reason }) => `${quantity} × ${productName} (${REASONS[reason] ?? reason})`,
    ),
    'Xem video mở hàng ở Quản trị → Khiếu nại và đổi trả',
  ],
});

export const complaintReceivedNotice = (
  requested: z.infer<typeof returnRequestedEvent.schema>,
  shopUrl: string,
): ICustomerNotice => {
  const { returnId, orderId } = requested;
  const orderCode = transferMemo(orderId);
  return serviceNotice(
    {
      ...page,
      ...party(requested),
      badge: 'Khiếu nại',
      kind: 'complaint_received',
      dedupeKey: `return:${returnId}:noted`,
      details: { orderCode, returnId },
      title: `Shop đã nhận khiếu nại của bạn (đơn #${orderCode})`,
      message: [
        'Shop sẽ xem video và thông tin bạn gửi. Khi shop xác nhận, bạn nhận được mã khiếu nại; nếu cần xem thêm, shop sẽ hỏi bạn.',
      ],
      rows: [
        ...requestRows(requested),
        ...requested.items.map(({ productName, quantity, reason }) => ({
          label: REASONS[reason] ?? reason,
          value: `${quantity} × ${productName}`,
        })),
      ],
    },
    shopUrl,
  );
};

export const complaintConfirmedNotice = (
  confirmed: z.infer<typeof complaintConfirmedEvent.schema>,
  shopUrl: string,
): ICustomerNotice => {
  const { returnId, orderId, isOpenedByShop } = confirmed;
  const orderCode = transferMemo(orderId);
  const code = complaintCode(returnId);
  return serviceNotice(
    {
      ...page,
      ...party(confirmed),
      badge: 'Khiếu nại',
      kind: 'complaint_confirmed',
      dedupeKey: `return:${returnId}:confirmed`,
      details: { orderCode, returnId, code },
      title: `Shop đã xác nhận khiếu nại ${code} (đơn #${orderCode})`,
      message: [
        isOpenedByShop
          ? 'Shop đã ghi lại và xác nhận khiếu nại bạn báo qua kênh liên hệ của shop.'
          : 'Shop đã xem bằng chứng và xác nhận khiếu nại của bạn.',
        'Tiếp theo, shop sẽ gửi phương án giải quyết để bạn xem và đồng ý trong trang đơn hàng.',
      ],
      rows: [orderRow(confirmed), { label: 'Mã khiếu nại', value: code, isHighlighted: true }],
    },
    shopUrl,
  );
};

export const evidenceRequestedNotice = (
  asked: z.infer<typeof evidenceRequestedEvent.schema>,
  shopUrl: string,
): ICustomerNotice => {
  const { returnId, orderId, note, dueAt } = asked;
  const orderCode = transferMemo(orderId);
  return serviceNotice(
    {
      ...page,
      ...party(asked),
      badge: 'Khiếu nại',
      kind: 'complaint_evidence_requested',
      dedupeKey: `return:${returnId}:evidence-request:${Date.parse(dueAt)}`,
      details: { orderCode, returnId, request: note, dueAt },
      title: `Shop cần thêm bằng chứng cho khiếu nại (đơn #${orderCode})`,
      message: [
        `Bạn gửi thêm ảnh hoặc video trong trang đơn hàng trong ${EVIDENCE_HOURS} giờ. Sau thời hạn này, shop quyết định theo những gì đã có.`,
      ],
      rows: [
        ...requestRows(asked),
        { label: 'Nội dung cần bổ sung', value: note },
        { label: 'Gửi trước', value: timeText(new Date(dueAt)), isHighlighted: true },
      ],
      note: `Cần giúp, bạn gọi hotline ${HOTLINE}.`,
    },
    shopUrl,
  );
};

export const evidenceAddedAlert = (added: z.infer<typeof evidenceAddedEvent.schema>): IAlert => ({
  kind: 'return_requested',
  orderId: added.orderId,
  dedupeKey: `return:${added.returnId}:evidence:${Date.parse(added.addedAt)}`,
  title: `Khách đã gửi thêm bằng chứng · đơn #${transferMemo(added.orderId)}`,
  lines: [
    // The words of the customer stay in the case: an alert goes to other places.
    added.hasNote ? 'Khách có ghi thêm lời nhắn.' : '',
    'Xem và xác nhận hoặc từ chối ở Quản trị → Khiếu nại và đổi trả.',
  ],
});

export const returnReceivedNotice = (
  received: z.infer<typeof returnReceivedEvent.schema>,
  shopUrl: string,
): ICustomerNotice => {
  const { returnId, orderId, proposedRefundVnd, note } = received;
  const title = `Shop đã nhận hàng trả lại (đơn #${transferMemo(orderId)})`;
  return serviceNotice(
    {
      ...page,
      ...party(received),
      badge: 'Trả hàng',
      kind: 'order_return_received',
      dedupeKey: `return:${returnId}:received`,
      details: {
        orderCode: transferMemo(orderId),
        returnId,
        proposedRefundVnd,
        ...(note !== null && { reason: note }),
      },
      title,
      message: [
        'Shop đã nhận lại mô hình bạn gửi trả và ghi nhận tình trạng hàng. Khoản hoàn tiền sẽ được thống nhất với bạn trong yêu cầu hỗ trợ.',
      ],
      rows: [
        ...rowsOf(received),
        { label: 'Số tiền shop đề xuất hoàn', value: vndText(proposedRefundVnd) },
        ...(note === null ? [] : [{ label: 'Ghi chú của shop', value: note }]),
      ],
    },
    shopUrl,
  );
};

export const returnRejectedNotice = (
  rejected: z.infer<typeof returnRejectedEvent.schema>,
  shopUrl: string,
): ICustomerNotice => {
  const { returnId, orderId, note } = rejected;
  return serviceNotice(
    {
      ...page,
      ...party(rejected),
      badge: 'Khiếu nại',
      kind: 'order_return_rejected',
      dedupeKey: `return:${returnId}:rejected`,
      details: { orderCode: transferMemo(orderId), returnId, reason: note },
      title: `Khiếu nại chưa được chấp nhận (đơn #${transferMemo(orderId)})`,
      message: [
        'Shop đã xem khiếu nại của bạn nhưng chưa thể chấp nhận. Bạn có thể xem lý do và liên hệ shop nếu cần.',
      ],
      rows: [...requestRows(rejected), { label: 'Lý do', value: note }],
    },
    shopUrl,
  );
};

/** The shop's offer, which waits for an answer, or that it is done. */
export const supportNotice = (offer: Offer, stage: 'offered' | 'resolved', shopUrl: string): ICustomerNotice => {
  const { returnId, orderId, version, outcome, refundVnd } = offer;
  const orderCode = transferMemo(orderId);
  const isOffered = stage === 'offered';
  return serviceNotice(
    {
      ...page,
      ...party(offer),
      badge: 'Hỗ trợ sau bán',
      kind: isOffered ? 'order_support_offered' : 'order_support_resolved',
      dedupeKey: `return:${returnId}:${stage}:${version}`,
      details: { orderCode, returnId, outcome, ...(refundVnd > 0 && { amountVnd: refundVnd }) },
      title: `${isOffered ? 'Shop đề xuất phương án hỗ trợ, chờ bạn đồng ý' : 'Phương án hỗ trợ đã hoàn tất'} (đơn #${orderCode})`,
      message: [
        isOffered
          ? 'Shop đã đưa ra phương án xử lý cho yêu cầu hỗ trợ của bạn. Bạn hãy xem kỹ và chọn đồng ý hoặc yêu cầu sửa phương án trong trang đơn hàng.'
          : 'Shop đã thực hiện xong phương án hỗ trợ mà bạn đã đồng ý.',
      ],
      rows: [
        ...rowsOf(offer),
        { label: 'Phương án', value: OUTCOMES[outcome] },
        ...(refundVnd > 0 ? [{ label: 'Số tiền hoàn', value: vndText(refundVnd) }] : []),
      ],
    },
    shopUrl,
  );
};

export const supportAnsweredAlert = (answer: z.infer<typeof supportAnsweredEvent.schema>): IAlert => {
  const { returnId, orderId, version, decision, hasNote } = answer;
  const isAccepted = decision === 'accepted';
  return {
    kind: 'return_requested',
    orderId,
    dedupeKey: `return:${returnId}:${decision}:${version}`,
    title: `Khách ${isAccepted ? 'đồng ý' : 'từ chối'} phương án cho khiếu nại ${complaintCode(returnId)}`,
    // The words of the customer stay in the return: an alert goes to other places.
    lines: isAccepted
      ? ['Thực hiện phương án đã thống nhất ở Quản trị → Khiếu nại và đổi trả.']
      : [
          hasNote ? 'Khách đã ghi điều muốn sửa trong lịch sử quyết định.' : '',
          'Liên hệ khách hoặc đưa phương án khác ở Quản trị → Khiếu nại và đổi trả.',
        ],
  };
};
