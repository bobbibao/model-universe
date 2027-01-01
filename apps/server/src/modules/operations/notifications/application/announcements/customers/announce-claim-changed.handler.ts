import { Inject } from '@nestjs/common';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { claimChangedEvent, type ClaimChangedPayload } from '#events/loyalty.events.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../notification-options.interface.js';
import { Announcer } from '../announcer.js';
import type { IAlert } from '../../notices/notices.service.js';
import { renderNotice } from '../notice-email.js';

/** It came, or came again with more evidence. What the member bought and paid stays in the admin site. */
const claimSubmittedAlert = (claimId: number, eventId: string): IAlert => ({
  kind: 'point_claim_submitted',
  orderId: null,
  dedupeKey: `point-claim:${claimId}:${eventId}`,
  title: `Khách xin tích điểm đơn cũ #${claimId}`,
  lines: ['Đối chiếu bằng chứng rồi cộng điểm hoặc trả lời khách.'],
});

@DomainEventHandler(claimChangedEvent)
export class AnnounceClaimChangedHandler implements IEventHandler<ClaimChangedPayload> {
  constructor(
    private readonly announcer: Announcer,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload }: IDomainEvent<ClaimChangedPayload>): Promise<void> {
    const { userId, claimId, status, points, tier } = payload;
    const label = {
      submitted: 'Shop đã nhận yêu cầu',
      checking: 'Shop đang kiểm tra',
      needs_evidence: 'Bạn cần bổ sung bằng chứng',
      rejected: 'Shop đã từ chối yêu cầu',
      cancelled: 'Bạn đã hủy yêu cầu',
      approved: `Shop đã xác nhận và cộng ${points} điểm`,
      corrected: `Shop đã điều chỉnh ${points > 0 ? '+' : ''}${points} điểm`,
    }[status];
    const subject = `Tích điểm đơn hàng cũ #${claimId} · ${label}`;
    const reason = subject + (tier ? `. Bạn đã lên hạng ${tier}.` : '');
    const { shopUrl } = this.options;
    const html = renderNotice(
      {
        subject,
        badge: 'Thành viên',
        title: label,
        message: [reason],
        details: [],
        action: { text: 'Xem yêu cầu', url: `${shopUrl}/vi/user-profile?section=membership` },
        note: 'Xem phản hồi của shop trong mục Tích điểm đơn hàng cũ.',
      },
      shopUrl,
    );
    const customer = {
      customerUserId: userId,
      kind: 'loyalty_claim',
      entityId: claimId,
      dedupeKey: `claim:${id}`,
      details: { reason },
      email: { subject, html },
    };
    await this.announcer.announce(id, 'claimChanged', () =>
      Promise.resolve({ customer, alert: status === 'submitted' ? claimSubmittedAlert(claimId, id) : null }),
    );
  }
}
