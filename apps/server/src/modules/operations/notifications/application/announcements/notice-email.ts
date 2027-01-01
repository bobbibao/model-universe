import { SHOP_CONTACT } from '@mu/domain';
import {
  escapeHtml,
  INK,
  MUTED,
  NAVY,
  PANEL,
  HAIRLINE,
  paragraph,
  renderEmail,
} from '#common/application/email-layout.js';

export interface IDetailRow {
  readonly label: string;
  readonly value: string;
  readonly isHighlighted?: boolean;
}

/** All of it is plain text; what people typed is escaped here. */
export interface INoticeEmail {
  /** When it is not the title. */
  readonly subject?: string;
  readonly badge: string;
  readonly title: string;
  readonly subtitle?: string;
  /** Paragraphs. */
  readonly message?: readonly string[];
  readonly details?: readonly IDetailRow[];
  readonly action: { readonly text: string; readonly url: string };
  readonly note?: string;
  /**
   * Asks in a box of its own to film the opening of the parcel, and says for how many hours a fault can be reported on
   * the site. Left out for goods that are handed over in person.
   */
  readonly reportHours?: number | undefined;
}

const DEFAULT_NOTE =
  'Đăng nhập tài khoản Model Universe để xem đầy đủ chi tiết và tiến trình xử lý. Không chia sẻ mật khẩu hoặc OTP.';

const PREVIEW_LENGTH = 140;

const wordsOf = (text: string): string =>
  ` ${text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;

/** Whether the heading holds this word for word. A bare number proves nothing: it can be of something else. */
const isSaidIn = (heading: string, text: string): boolean => {
  if (/^#\d+$/.test(text)) return [...heading.matchAll(/#\d+/g)].some(([code]) => code === text);
  return /\p{L}/u.test(text) && wordsOf(heading).includes(wordsOf(text));
};

/** What the subject does not say yet: the facts, the important ones first, then the text. */
const previewOf = ({
  subject = '',
  title,
  subtitle,
  message = [],
  details = [],
  note = DEFAULT_NOTE,
}: INoticeEmail) => {
  const heading = `${subject} ${title}`;
  const facts = [...details.filter((row) => row.isHighlighted), ...details.filter((row) => !row.isHighlighted)]
    .filter(({ value }) => value !== '' && !isSaidIn(heading, value))
    .map(({ label, value }) => `${label}: ${value}`);
  const texts = [subtitle ?? '', ...message].filter((text) => text !== '' && !isSaidIn(heading, text));
  const preview = ([...facts, ...texts].join(' · ') || note).replace(/\s+/g, ' ');
  return preview.length > PREVIEW_LENGTH ? `${preview.slice(0, PREVIEW_LENGTH - 1).trimEnd()}…` : preview;
};

const FILMING: readonly (readonly [label: string, text: string])[] = [
  ['Trước khi mở', 'quay toàn bộ kiện hàng, rõ mã vận đơn và tình trạng bên ngoài.'],
  ['Trong lúc mở', 'quay một mạch, không tạm dừng, không cắt ghép hay chỉnh sửa.'],
  ['Kiểm tra hàng', 'quay rõ mô hình, phụ kiện đi kèm và các chi tiết.'],
];
const GOLD = '#d4af65';

/** Hard to pass over: without the film the shop cannot tell what was missing or broken. */
const filmingBox = (hours: number): string => {
  const line = (label: string, text: string): string =>
    `<tr><td style="padding: 5px 0; font-size: 14px; line-height: 1.55; color: #ffffff;"><strong style="color: ${GOLD};">${label}:</strong> ${text}</td></tr>`;
  const report = `giữ nguyên bao bì, không tự sửa hay dán, báo shop trong ${hours} giờ sau khi nhận. Quá thời hạn, bạn liên hệ shop qua Zalo, Messenger hoặc hotline ${SHOP_CONTACT.localPhone}.`;
  return `
    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 8px 0 16px 0; background-color: ${NAVY}; border: 2px solid ${GOLD}; border-radius: 12px;">
      <tr><td style="padding: 18px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr><td style="padding-bottom: 8px; font-size: 19px; line-height: 1.35; font-weight: 700; color: #ffffff;">Quan trọng: quay video khi mở hàng</td></tr>
          ${FILMING.map(([label, text]) => line(label, text)).join('')}${line('Nếu có vấn đề', report)}
        </table>
      </td></tr>
    </table>`;
};

const detailTable = (rows: readonly IDetailRow[]): string => {
  if (!rows.length) return '';
  const cells = rows.map(({ label, value, isHighlighted = false }, index) => {
    const line = index ? `border-top: 1px solid ${HAIRLINE};` : '';
    const look = isHighlighted ? `color: ${NAVY}; font-weight: 700;` : `color: ${INK}; font-weight: 500;`;
    return `
      <tr>
        <td style="padding: 12px 0 12px 18px; ${line} font-size: 13px; line-height: 1.5; color: ${MUTED}; width: 42%;" valign="top">${escapeHtml(label)}</td>
        <td align="right" style="padding: 12px 18px 12px 12px; ${line} font-size: 14px; line-height: 1.5; ${look}" valign="top">${escapeHtml(value)}</td>
      </tr>`;
  });
  return `
    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 8px 0 16px 0; background-color: ${PANEL}; border-radius: 12px;">${cells.join('')}
    </table>`;
};

export const renderNotice = (notice: INoticeEmail, shopUrl: string): string => {
  const { badge, title, subtitle, message = [], details = [], action, note = DEFAULT_NOTE, reportHours } = notice;
  const news = details.filter(({ value }) => !isSaidIn(title, value));
  return renderEmail(
    {
      preheader: escapeHtml(previewOf(notice)),
      badge: escapeHtml(badge),
      title: escapeHtml(title),
      ...(subtitle !== undefined && { subtitle: escapeHtml(subtitle) }),
      contentHtml: [
        ...message.map((text) => paragraph(escapeHtml(text))),
        reportHours === undefined ? '' : filmingBox(reportHours),
        detailTable(news),
      ].join(''),
      actionButton: { text: escapeHtml(action.text), url: action.url },
      noteHtml: escapeHtml(note),
    },
    shopUrl,
  );
};

const MAX_LABEL_LENGTH = 35;

/** The email of an alert: every `Label: value` line is a row, the others are text. */
export const renderAlert = (title: string, lines: readonly string[], url: string, shopUrl: string): string => {
  const details: IDetailRow[] = [];
  const message: string[] = [];
  for (const line of lines) {
    const end = line.indexOf(': ');
    if (end > 0 && end < MAX_LABEL_LENGTH) details.push({ label: line.slice(0, end), value: line.slice(end + 2) });
    else message.push(line);
  }
  return renderNotice(
    {
      badge: 'Cảnh báo quản trị',
      title,
      message,
      details,
      action: { text: 'Mở trang quản trị', url },
      note: 'Thông báo nội bộ dành riêng cho ban quản trị Model Universe.',
    },
    shopUrl,
  );
};
