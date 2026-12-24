import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { incidentReportedEvent } from '#events/audit.events.js';
import { Announcer } from '../announcer.js';
import type { IAlert } from '../notices.service.js';

type Payload = z.infer<typeof incidentReportedEvent.schema>;

const WHERE_LENGTH = 200;
const MESSAGE_LENGTH = 600;

@DomainEventHandler(incidentReportedEvent)
export class AnnounceIncidentHandler implements IEventHandler<Payload> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const { reference, source, where, message, code, status, userId } = payload;
    const alert: IAlert = {
      kind: 'system_error',
      orderId: null,
      dedupeKey: `system_error:${reference}`,
      title: source === 'browser' ? 'Lỗi trên trang của khách' : 'Lỗi hệ thống khi khách thao tác',
      lines: [
        `Mã tham chiếu: ${reference}`,
        `Ở đâu: ${where.slice(0, WHERE_LENGTH)}`,
        `Người gặp: ${userId === null ? 'Khách chưa đăng nhập' : `Tài khoản #${userId}`}`,
        `Lỗi: ${message.slice(0, MESSAGE_LENGTH)}`,
        code === null ? '' : `Mã lỗi: ${code}${status === null ? '' : ` (HTTP ${status})`}`,
        'Cùng loại lỗi trong giờ này chỉ báo một lần; tìm các lần khác trong nhật ký theo mã tham chiếu.',
      ],
    };
    await this.announcer.announce(id, 'incident', () => Promise.resolve({ alert }));
  }
}
