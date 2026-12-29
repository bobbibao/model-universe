import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { connectionAllowedEvent } from '#events/connections.events.js';
import type { IAdminNotice, ICustomerNotice } from '../../notices/notices.service.js';
import { Announcer } from '../announcer.js';
import { renderNotice } from '../notice-email.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../notification-options.interface.js';

type Payload = z.infer<typeof connectionAllowedEvent.schema>;

const noticeForAdmins = ({ application, returnHost, scopes, userId, connectionId }: Payload): IAdminNotice => {
  const may = scopes.some((scope) => scope.endsWith(':write')) ? 'xem và thay đổi' : 'chỉ xem';
  return {
    subject: `${application} vừa được kết nối với cửa hàng`,
    message:
      `Quản trị viên #${userId} đã cho ${application} (${returnHost}) ${may} dữ liệu của cửa hàng.\n` +
      'Nếu không phải bạn hoặc người của cửa hàng, hãy rút kết nối ở Vận hành AI, mục Ứng dụng kết nối, rồi đổi mật khẩu.',
    severity: 'warning',
    dedupeKey: `connection-allowed:${connectionId}`,
    isAlwaysSent: true,
  };
};

const noticeForCustomer = (
  { application, returnHost, userId, connectionId }: Payload,
  shopUrl: string,
): ICustomerNotice => {
  const title = `${application} vừa được kết nối với tài khoản của bạn`;
  const html = renderNotice(
    {
      badge: 'Bảo mật',
      title,
      message: [
        `Từ giờ ${application} (${returnHost}) làm được những việc bạn đã cho phép, thay mặt bạn.`,
        'Nếu không phải bạn, hãy ngắt kết nối ngay rồi đổi mật khẩu.',
      ],
      action: { text: 'Xem ứng dụng đã kết nối', url: `${shopUrl}/vi/account/connections` },
    },
    shopUrl,
  );
  return {
    ...{ customerUserId: userId, kind: 'connection_allowed', entityId: connectionId },
    dedupeKey: `connection-allowed:${connectionId}`,
    details: { application, returnHost },
    email: { subject: title, html },
  };
};

/** Whoever got into an account by a trick would connect an application first, so the owner of it always hears of one. */
@DomainEventHandler(connectionAllowedEvent)
export class AnnounceConnectionAllowedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const said =
      payload.audience === 'admin'
        ? { notice: noticeForAdmins(payload) }
        : { customer: noticeForCustomer(payload, this.options.shopUrl) };
    await this.announcer.announce(id, 'connectionAllowed', () => Promise.resolve(said));
  }
}
