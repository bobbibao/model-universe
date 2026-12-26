import type { z } from 'zod';
import { transferMemo } from '@mu/domain';
import type {
  returnReceivedEvent,
  returnRejectedEvent,
  returnRequestedEvent,
  supportAnsweredEvent,
  supportOfferedEvent,
} from '#events/returns.events.js';
import type { IAlert, ICustomerNotice } from '../../notices/services/notices.service.js';
import { vndText } from '../shared/notice-email.js';
import { serviceNotice } from '../shared/service-notice.js';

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
const rowsOf = ({ orderId, returnId }: IReturnRef) => [
  { label: 'Đơn hàng', value: `#${transferMemo(orderId)}`, isHighlighted: true },
  { label: 'Yêu cầu hỗ trợ', value: `#${returnId}` },
];
const party = ({ customerUserId, orderId }: IReturnRef) => ({ customerUserId, entityId: orderId });

export const returnRequestedAlert = (requested: z.infer<typeof returnRequestedEvent.schema>): IAlert => ({
  kind: 'return_requested',
  orderId: requested.orderId,
  dedupeKey: `return:${requested.returnId}:requested`,
  title: `Yêu cầu đổi trả mới · đơn #${transferMemo(requested.orderId)}`,
  lines: [
    ...requested.items.map(
      ({ productName, quantity, reason }) => `${quantity} × ${productName} (${REASONS[reason] ?? reason})`,
    ),
    'Xem video mở hàng ở Quản trị → Đổi trả',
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
      badge: 'Trả hàng',
      kind: 'order_return_rejected',
      dedupeKey: `return:${returnId}:rejected`,
      details: { orderCode: transferMemo(orderId), returnId, reason: note },
      title: `Yêu cầu trả hàng chưa được chấp nhận (đơn #${transferMemo(orderId)})`,
      message: [
        'Shop đã xem yêu cầu trả hàng của bạn nhưng chưa thể chấp nhận. Bạn có thể xem lý do và liên hệ shop nếu cần.',
      ],
      rows: [...rowsOf(rejected), { label: 'Lý do', value: note }],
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
    title: `Khách ${isAccepted ? 'đồng ý' : 'từ chối'} phương án đổi trả #${returnId}`,
    // The words of the customer stay in the return: an alert goes to other places.
    lines: isAccepted
      ? ['Thực hiện phương án đã thống nhất ở Quản trị → Đổi trả.']
      : [
          hasNote ? 'Khách đã ghi điều muốn sửa trong lịch sử quyết định.' : '',
          'Liên hệ khách hoặc đưa phương án khác ở Quản trị → Đổi trả.',
        ],
  };
};
