import type { z } from 'zod';
import type {
  buybackEvidenceRequestedEvent,
  buybackOfferedEvent,
  buybackReceivedEvent,
  conditionCaseDecidedEvent,
  pawnChangedEvent,
  pawnDueEvent,
  tradeInEvidenceAddedEvent,
  tradeInRequestedEvent,
} from '#events/trade-in.events.js';
import type { IAlert, ICustomerNotice } from '../../notices/notices.service.js';
import { type IDetailRow } from '../notice-email.js';
import { vndText } from '#common/domain/vnd-text.js';
import { HOTLINE, timeText } from '../orders/order-messages.js';
import { serviceNotice } from '../service-notice.js';

type Requested = z.infer<typeof tradeInRequestedEvent.schema>;
type PawnDue = z.infer<typeof pawnDueEvent.schema>;

const SERVICES = {
  buyback: { name: 'thu mua', kind: 'buyback_requested' },
  pawn: { name: 'cầm đồ', kind: 'pawn_requested' },
} as const;
const buybackPage = { badge: 'Thu mua', path: '/vi/services/sell', linkText: 'Xem yêu cầu thu mua' };
const pawnPage = {
  badge: 'Cầm cố',
  path: '/vi/user-profile?section=inbox',
  linkText: 'Xem hợp đồng',
  note: `Shop cam kết bảo lưu và niêm phong tài sản an toàn, không tự ý thanh lý tài sản khi chưa đối chiếu. Cần hỗ trợ, vui lòng liên hệ hotline ${HOTLINE}.`,
};
const buybackCode = (id: number) => `TM${id}`;
const dayText = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const party = ({ requestId, customerUserId }: { readonly requestId: number; readonly customerUserId: number }) => ({
  customerUserId,
  entityId: requestId,
});

export const tradeInRequestedAlert = (request: Requested): IAlert => {
  const {
    service,
    requestId: id,
    modelName,
    needsConditionDecision: isProposal,
    tradeProductId,
    isEvidenceMissing,
  } = request;
  const { name, kind } = SERVICES[service];
  return {
    kind: isProposal ? 'service_condition_proposal' : kind,
    orderId: null,
    page: service,
    dedupeKey: `${service}:${id}:${isProposal ? 'condition:' : ''}submitted`,
    title: isProposal
      ? `Khách đề xuất tình trạng ${service === 'pawn' ? 'cầm' : 'thu/trade'} mới #${id}`
      : `Yêu cầu ${tradeProductId === null ? name : 'đổi máy'} mới #${id}`,
    lines: [
      `Mô hình: ${modelName}`,
      tradeProductId === null ? '' : `Muốn đổi lấy: sản phẩm #${tradeProductId}`,
      isEvidenceMissing ? 'Thiếu bằng chứng, đã yêu cầu khách bổ sung' : '',
    ],
  };
};

export const evidenceAddedAlert = (added: z.infer<typeof tradeInEvidenceAddedEvent.schema>): IAlert => ({
  kind: 'service_condition_proposal',
  orderId: null,
  page: added.service,
  dedupeKey: `${added.service}:${added.requestId}:evidence:${added.version}`,
  title: 'Khách đã bổ sung bằng chứng tình trạng',
  lines: [`Yêu cầu ${SERVICES[added.service].name}: #${added.requestId}`],
});

export const conditionDecidedNotice = (
  decided: z.infer<typeof conditionCaseDecidedEvent.schema>,
  shopUrl: string,
): ICustomerNotice => {
  const { service, requestId, version, result, note } = decided;
  const isPawn = service === 'pawn';
  return serviceNotice(
    {
      ...(isPawn ? pawnPage : buybackPage),
      ...party(decided),
      kind: `${service}_condition_case`,
      dedupeKey: `${service}:${requestId}:condition:${version}`,
      details: { status: result, message: note },
      title: `Shop đề xuất về tình trạng mô hình ${isPawn ? 'cầm' : 'thu mua'} #${requestId}`,
      message: [note],
    },
    shopUrl,
  );
};

export const evidenceRequestedNotice = (
  asked: z.infer<typeof buybackEvidenceRequestedEvent.schema>,
  shopUrl: string,
): ICustomerNotice => {
  const code = buybackCode(asked.requestId);
  return serviceNotice(
    {
      ...buybackPage,
      ...party(asked),
      kind: 'buyback_need_evidence',
      dedupeKey: `buyback:${asked.requestId}:evidence:${asked.version}`,
      details: { code, request: asked.evidenceRequest },
      title: `Yêu cầu bổ sung hình ảnh/video cho đơn thu mua ${code}`,
      message: ['Để định giá chính xác cho yêu cầu thu mua của bạn, shop cần bạn bổ sung thêm thông tin sau:'],
      rows: [
        { label: 'Mã yêu cầu', value: code, isHighlighted: true },
        { label: 'Nội dung cần bổ sung', value: asked.evidenceRequest },
      ],
    },
    shopUrl,
  );
};

export const buybackReceivedNotice = (
  received: z.infer<typeof buybackReceivedEvent.schema>,
  at: Date,
  shopUrl: string,
): ICustomerNotice => {
  const { requestId, modelName, expectedVnd } = received;
  const code = buybackCode(requestId);
  return serviceNotice(
    {
      ...buybackPage,
      ...party(received),
      kind: 'buyback_received',
      dedupeKey: `buyback:${requestId}:received`,
      details: { code, productName: modelName },
      title: `Đã nhận sản phẩm thu mua ${code}`,
      message: [
        'Shop sẽ tiến hành quay video mở kiện, kiểm định tình trạng thực tế và đối chiếu phụ kiện trước khi báo giá chính thức.',
      ],
      rows: [
        { label: 'Mã yêu cầu', value: code, isHighlighted: true },
        { label: 'Sản phẩm mô hình', value: modelName },
        { label: 'Thời gian tiếp nhận', value: timeText(at) },
        { label: 'Giá thu dự kiến', value: expectedVnd === null ? 'Định giá thủ công' : vndText(expectedVnd) },
      ],
    },
    shopUrl,
  );
};

export const buybackOfferedNotice = (
  offer: z.infer<typeof buybackOfferedEvent.schema>,
  shopUrl: string,
): ICustomerNotice => {
  const { requestId, version, stage, amountVnd, earlierVnd, deductionDifferenceVnd } = offer;
  const { newIssueCount, resolvedIssueCount } = offer;
  const code = buybackCode(requestId);
  const about = { label: 'Mã yêu cầu', value: code, isHighlighted: true };
  if (stage === 'preliminary')
    return serviceNotice(
      {
        ...buybackPage,
        ...party(offer),
        kind: 'buyback_preliminary_quote',
        dedupeKey: `buyback:${requestId}:preliminary:${version}`,
        details: { code, amountVnd },
        title: `Báo giá sơ bộ cho yêu cầu thu mua ${code}`,
        message: ['Bạn vui lòng xem báo giá sơ bộ và gửi sản phẩm về showroom nếu đồng ý:'],
        rows: [about, { label: 'Giá thu dự kiến', value: vndText(amountVnd), isHighlighted: true }],
      },
      shopUrl,
    );
  const isAdjusted = newIssueCount > 0 || resolvedIssueCount > 0;
  const rows: IDetailRow[] = [
    about,
    {
      label: 'Giá thu dự kiến ban đầu',
      value: earlierVnd === null ? 'Định giá thủ công' : vndText(earlierVnd),
    },
    { label: 'Lỗi phát hiện thêm', value: String(newIssueCount) },
    { label: 'Lỗi khai báo nhưng không có', value: String(resolvedIssueCount) },
    { label: 'Chênh lệch khấu trừ', value: vndText(deductionDifferenceVnd) },
    { label: 'Giá thu chính thức đề xuất', value: vndText(amountVnd), isHighlighted: true },
  ];
  return serviceNotice(
    {
      ...buybackPage,
      ...party(offer),
      kind: isAdjusted ? 'buyback_final_quote_adjusted' : 'buyback_final_quote',
      dedupeKey: `buyback:${requestId}:final:${version}`,
      details: {
        code,
        amountVnd,
        estimateVnd: earlierVnd,
        newIssueCount,
        resolvedIssueCount,
        deductionDifferenceVnd,
      },
      title: `Kết quả kiểm định và giá thu chính thức – ${code}`,
      message: ['Shop đã kiểm tra sản phẩm thực tế. Dưới đây là biên bản đối chiếu và giá thu chính thức:'],
      rows,
    },
    shopUrl,
  );
};

export const pawnChangedNotice = (
  change: Omit<z.infer<typeof pawnChangedEvent.schema>, 'action'>,
  eventId: string,
  shopUrl: string,
): ICustomerNotice =>
  serviceNotice(
    {
      ...pawnPage,
      ...party(change),
      kind: 'pawn_update',
      dedupeKey: `email-event:pawn:${eventId}`,
      details: { version: change.version },
      title: `Cập nhật hợp đồng cầm #${change.requestId}`,
      message: [
        'Hồ sơ cầm cố của bạn vừa có cập nhật mới từ Model Universe. Bạn vui lòng đăng nhập vào tài khoản để xem chi tiết và thực hiện các bước tiếp theo.',
      ],
    },
    shopUrl,
  );

const REMINDER_DAYS = { ten_days_left: 10, five_days_left: 5 } as const;

export const pawnDueNotice = (due: PawnDue, shopUrl: string): ICustomerNotice => {
  const { requestId, dueAt, stage } = due;
  const contract = [
    { label: 'Mã hợp đồng', value: `#${requestId}`, isHighlighted: true },
    { label: 'Ngày đến hạn', value: dayText(dueAt) },
  ];
  if (stage === 'ten_days_left' || stage === 'five_days_left') {
    const days = REMINDER_DAYS[stage];
    return serviceNotice(
      {
        ...pawnPage,
        ...party(due),
        kind: 'pawn_due',
        dedupeKey: `pawn:${requestId}:${dueAt}:T-${days}`,
        details: { days, dueAt },
        title: `Nhắc hạn hợp đồng cầm cố #${requestId} (còn ${days} ngày)`,
        message: [
          `Hợp đồng cầm cố #${requestId} của bạn tại Model Universe sắp đến hạn vào ngày ${dayText(dueAt)}. Vui lòng liên hệ showroom để thực hiện đối chiếu, chuộc lại tài sản hoặc đề nghị gia hạn hợp đồng.`,
        ],
        rows: [...contract, { label: 'Thời gian còn lại', value: `${days} ngày`, isHighlighted: true }],
      },
      shopUrl,
    );
  }
  const status = stage === 'grace' ? 'DUE_GRACE' : 'OVERDUE_REVIEW';
  return serviceNotice(
    {
      ...pawnPage,
      ...party(due),
      kind: 'pawn_overdue',
      dedupeKey: `pawn:${requestId}:${dueAt}:${status}`,
      details: { dueAt, stage: status },
      title: `Thông báo đối chiếu hợp đồng cầm #${requestId}`,
      message: [
        `Hợp đồng cầm cố #${requestId} đã đến hạn thanh toán. Đội ngũ quản lý hợp đồng của Model Universe sẽ tiến hành đối chiếu cùng bạn. Shop cam kết không tự động thanh lý tài sản.`,
      ],
      rows: [
        ...contract,
        {
          label: 'Giai đoạn xử lý',
          value: stage === 'grace' ? 'Thời gian ân hạn' : 'Đối soát quá hạn',
          isHighlighted: true,
        },
      ],
    },
    shopUrl,
  );
};
