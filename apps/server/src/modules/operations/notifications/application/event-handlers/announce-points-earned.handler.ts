import { Inject } from '@nestjs/common';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { pointsEarnedEvent, type PointsEarnedPayload } from '#events/loyalty.events.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../ports/notification-options.interface.js';
import { Announcer } from '../services/announcer.js';
import { renderNotice } from '../messages/notice-email.js';

const reasonOf = ({ source, points, entityId }: PointsEarnedPayload): string => {
  if (source === 'review') return `Thưởng +${points} điểm cho đánh giá sản phẩm của bạn.`;
  if (source === 'profile') return `Thưởng +${points} điểm cho việc hoàn thiện đầy đủ thông tin hồ sơ cá nhân.`;
  return `Bạn đã tích lũy thành công +${points} điểm từ đơn hàng #${entityId}.`;
};

@DomainEventHandler(pointsEarnedEvent)
export class AnnouncePointsEarnedHandler implements IEventHandler<PointsEarnedPayload> {
  constructor(
    private readonly announcer: Announcer,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload }: IDomainEvent<PointsEarnedPayload>): Promise<void> {
    const { userId, points, source, entityId } = payload;
    const reason = reasonOf(payload);
    const text = `+${points.toLocaleString('vi-VN')} điểm`;
    const { shopUrl } = this.options;
    const html = renderNotice(
      {
        badge: 'Điểm tích luỹ',
        title: 'Bạn vừa nhận được điểm thưởng thành viên',
        message: ['Cảm ơn bạn đã luôn tin tưởng và đồng hành cùng Model Universe.'],
        details: [
          { label: 'Điểm thưởng nhận được', value: text, isHighlighted: true },
          { label: 'Nội dung tích luỹ', value: reason },
        ],
        action: { text: 'Xem ví điểm thưởng & Quyền lợi', url: `${shopUrl}/vi/user-profile?section=loyalty` },
        note: 'Điểm thưởng thành viên có thể dùng để đổi lấy voucher ưu đãi theo chương trình khách hàng thân thiết.',
      },
      shopUrl,
    );
    const details = { points, reason, ...(source === 'order' && { orderId: entityId }) };
    const customer = {
      customerUserId: userId,
      kind: 'loyalty_earned',
      entityId,
      // An order can earn more than once, after an amount was corrected.
      dedupeKey: `loyalty:${id}`,
      details,
      email: { subject: `Bạn vừa nhận được ${text} tích luỹ Model Universe!`, html },
    };
    await this.announcer.announce(id, 'pointsEarned', () => Promise.resolve({ customer }));
  }
}
