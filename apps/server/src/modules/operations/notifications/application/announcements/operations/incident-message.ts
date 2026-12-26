import type { z } from 'zod';
import type { incidentReportedEvent } from '#events/audit.events.js';
import type { IAlert } from '../../notices/services/notices.service.js';

export type ReportedIncident = z.infer<typeof incidentReportedEvent.schema>;

const WHERE_LENGTH = 200;
const MESSAGE_LENGTH = 600;
const TITLES: Readonly<Record<ReportedIncident['source'], string>> = {
  api: 'Lỗi hệ thống khi khách thao tác',
  browser: 'Lỗi trên trang của khách',
  worker: 'Việc chạy nền cần xem lại',
};

export const incidentAlert = (incident: ReportedIncident): IAlert => {
  const { reference, source, where, message, code, status, userId } = incident;
  const isOfPerson = source !== 'worker';
  const person = userId === null ? 'Khách chưa đăng nhập' : `Tài khoản #${userId}`;
  return {
    kind: 'system_error',
    orderId: null,
    dedupeKey: `system_error:${reference}`,
    title: TITLES[source],
    lines: [
      `Mã tham chiếu: ${reference}`,
      `Ở đâu: ${where.slice(0, WHERE_LENGTH)}`,
      isOfPerson ? `Người gặp: ${person}` : '',
      `Lỗi: ${message.slice(0, MESSAGE_LENGTH)}`,
      code === null ? '' : `Mã lỗi: ${code}${status === null ? '' : ` (HTTP ${status})`}`,
      isOfPerson
        ? 'Cùng loại lỗi trong giờ này chỉ báo một lần; tìm các lần khác trong nhật ký theo mã tham chiếu.'
        : 'Xem chi tiết ở trang Sự cố kỹ thuật theo mã tham chiếu.',
    ],
  };
};
