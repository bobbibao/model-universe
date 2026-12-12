import { createHash, randomBytes } from 'crypto';
import Logger from '../../../shared/server/utils/logger';
import NotificationDispatchService from './NotificationDispatchService';
import { adminPageUrl } from './delivery/Messages';

// Technical errors customers run into (owner rule of 2026-12-12): the customer never sees a technical message, only a
// friendly one with a short reference; the shop gets an admin alert (Telegram "system" group and the admin alerts page)
// with the reference, where it happened, who hit it and the real error, so it can be traced and fixed. One alert per
// kind of error per hour: a failure that repeats for many customers does not flood the group, the log keeps every one.
export interface Incident {
  // Where it happened: the API route ("POST /api/fulfillment/quote") or the page for a browser error.
  where: string;
  message: string;
  code?: string;
  status?: number;
  userId?: number | null;
  role?: string | null;
  // 'api' (a request failed on the server) or 'browser' (the page itself failed, reported by the client).
  source: 'api' | 'browser';
  detail?: string;
}

// A reference the customer can quote to the shop: 6 letters and digits without look-alikes.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const incidentRef = () => Array.from(randomBytes(6), (byte) => ALPHABET[byte % ALPHABET.length]).join('');

// Numbers, ids and quoted values vary between occurrences of the same failure; they are left out of its fingerprint.
const fingerprint = (incident: Incident) =>
  createHash('sha1')
    .update(
      [
        incident.source,
        incident.where.replace(/\d+/g, '#'),
        incident.code ?? '',
        incident.message.replace(/\d+/g, '#'),
      ].join('|'),
    )
    .digest('hex')
    .slice(0, 16);

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export default class SystemIncidentService {
  private dispatch = new NotificationDispatchService();

  // Records the incident and alerts the shop. Never throws: reporting must not turn one failure into another.
  async report(incident: Incident, ref = incidentRef()) {
    Logger.ERROR(`[incident ${ref}] ${incident.source} ${incident.where}: ${incident.message}`, incident.detail ?? '');
    try {
      const hour = new Date().toISOString().slice(0, 13);
      const who = incident.userId
        ? `${incident.role === 'USER' || !incident.role ? 'Khách' : incident.role} #${incident.userId}`
        : 'Khách chưa đăng nhập';
      await this.dispatch.alertAdmins({
        kind: 'system_error',
        orderId: null,
        dedupeKey: `system_error:${fingerprint(incident)}:${hour}`,
        title: incident.source === 'browser' ? 'Lỗi trên trang của khách' : 'Lỗi hệ thống khi khách thao tác',
        content: [
          `Mã tham chiếu: ${ref}`,
          `Ở đâu: ${clip(incident.where, 200)}`,
          `Người gặp: ${who}`,
          `Lỗi: ${clip(incident.message, 600)}`,
          incident.code ? `Mã lỗi: ${incident.code}${incident.status ? ` (HTTP ${incident.status})` : ''}` : '',
          incident.detail ? `Chi tiết: ${clip(incident.detail, 800)}` : '',
          'Cùng loại lỗi trong giờ này chỉ báo một lần; xem log máy chủ theo mã tham chiếu.',
        ]
          .filter(Boolean)
          .join('\n'),
        link: { text: 'Mở cảnh báo', url: adminPageUrl('alerts') },
      });
    } catch (error) {
      Logger.ERROR(`[incident ${ref}] could not alert the shop`, error);
    }
    return ref;
  }
}
