import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { connectionAllowedEvent } from '#events/connections.events.js';
import { Announcer } from '../announcer.js';

type Payload = z.infer<typeof connectionAllowedEvent.schema>;

@DomainEventHandler(connectionAllowedEvent)
export class AnnounceConnectionAllowedHandler implements IEventHandler<Payload> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const { application, returnHost, scopes, userId, connectionId } = payload;
    const may = scopes.includes('products:write') ? 'xem và sửa' : 'chỉ xem';
    const notice = {
      subject: `${application} vừa được kết nối với cửa hàng`,
      message:
        `Quản trị viên #${userId} đã cho ${application} (${returnHost}) ${may} sản phẩm.\n` +
        'Nếu không phải bạn hoặc người của cửa hàng, hãy rút kết nối ở Vận hành AI, mục Ứng dụng kết nối, rồi đổi mật khẩu.',
      severity: 'warning',
      dedupeKey: `connection-allowed:${connectionId}`,
      isAlwaysSent: true,
    } as const;
    await this.announcer.announce(id, 'connectionAllowed', () => Promise.resolve({ notice }));
  }
}
