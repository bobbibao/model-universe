import { formatDate, formatDateTime } from '@mu/ui';
import type { MessageState } from './alert';

/** Who got a message. Staff without the right to know see only by which way it went. */
export const recipientText = ({ channel, recipient }: Pick<MessageState, 'channel' | 'recipient'>): string => {
  switch (channel) {
    case 'email':
      return recipient ?? 'Email';
    case 'telegram':
      return recipient ? `Nhóm Telegram ${recipient}` : 'Nhóm Telegram';
    case 'push':
      return recipient ? `Trình duyệt của ${recipient}` : 'Trình duyệt của khách';
  }
};

const MAIL_ERROR = /^The mail server did not take the message \((\w+)\)\.$/;
const MAIL_PROBLEMS: Readonly<Record<string, string>> = {
  EENVELOPE: 'Máy chủ email từ chối địa chỉ này. Hãy kiểm tra địa chỉ rồi gửi lại.',
  EAUTH: 'Email của shop không đăng nhập được. Hãy kiểm tra tài khoản gửi email.',
  ECONNECTION: 'Không kết nối được máy chủ email.',
  ESOCKET: 'Không kết nối được máy chủ email.',
  EDNS: 'Không kết nối được máy chủ email.',
  ETIMEDOUT: 'Máy chủ email không trả lời.',
  EMESSAGE: 'Máy chủ email không nhận nội dung này.',
};

/** What the server writes beside a message that did not go out. */
const PROBLEMS: Readonly<Record<string, string>> = {
  'Email is not configured.': 'Shop chưa cài đặt gửi email.',
  'The address belongs to nobody.': 'Địa chỉ này không có thật nên không gửi.',
  'Telegram is not configured.': 'Shop chưa cài đặt bot Telegram.',
  'No Telegram group is connected.': 'Chưa kết nối nhóm Telegram nào. Thêm bot vào nhóm rồi gõ /ketnoi.',
  'Telegram did not answer.': 'Telegram không trả lời.',
  'Web Push is not configured.': 'Shop chưa cài đặt thông báo trên trình duyệt.',
  'The customer turned it off on this browser.': 'Khách đã tắt thông báo trên trình duyệt này.',
  'The browser does not take messages any more.': 'Trình duyệt này không nhận thông báo nữa.',
  'The worker stopped while it was sending.': 'Máy chủ dừng giữa lúc gửi.',
};
const TELEGRAM_REFUSAL = 'Telegram refused: ';

/** Why a message did not go out, in the words of the shop; one nobody has met here stays as the server wrote it. */
export const problemText = (error: string): string => {
  const mailCode = MAIL_ERROR.exec(error)?.[1];
  if (mailCode) return MAIL_PROBLEMS[mailCode] ?? `Máy chủ email không nhận tin này (${mailCode}).`;
  if (error.startsWith(TELEGRAM_REFUSAL)) return `Telegram từ chối: ${error.slice(TELEGRAM_REFUSAL.length)}`;
  return PROBLEMS[error] ?? error;
};

/** The day only when it is another one than the day of the notice beside it. */
export const sentTimeText = (sentAt: string, noticeAt: string | undefined): string => {
  const text = formatDateTime(sentAt);
  if (noticeAt === undefined) return text;
  const day = formatDate(sentAt);
  return day === formatDate(noticeAt) ? text.replace(day, '').replace(',', '').trim() : text;
};
