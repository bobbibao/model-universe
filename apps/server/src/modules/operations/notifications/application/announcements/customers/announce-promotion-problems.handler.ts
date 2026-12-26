import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { promotionProblemsFoundEvent } from '#events/loyalty.events.js';
import { Announcer } from '../services/announcer.js';
import type { IAlert } from '../../notices/services/notices.service.js';

type Payload = z.infer<typeof promotionProblemsFoundEvent.schema>;

@DomainEventHandler(promotionProblemsFoundEvent)
export class AnnouncePromotionProblemsHandler implements IEventHandler<Payload> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const { day, negativeProfitOrderIds, doubleEarnedOrderIds, changedPriceProductIds } = payload;
    const lines = [
      { text: 'Đơn lỗ sau khuyến mãi', ids: negativeProfitOrderIds },
      { text: 'Đơn được cộng điểm hai lần', ids: doubleEarnedOrderIds },
      {
        text: 'Sản phẩm đổi giá sau khi duyệt (mã giảm bị chặn đến khi duyệt lại)',
        ids: changedPriceProductIds,
      },
    ]
      .filter(({ ids }) => ids.length)
      .map(({ text, ids }) => `${text}: ${ids.map((entityId) => `#${entityId}`).join(', ')}`);
    const alert: IAlert = {
      kind: 'promotion_reconciliation',
      orderId: null,
      page: 'pricing/reconciliation',
      dedupeKey: `promotion-reconciliation:${day}`,
      title: `Đối soát khuyến mãi ngày ${day}: ${lines.length} nhóm cần kiểm tra`,
      lines,
    };
    await this.announcer.announce(id, 'promotionProblems', () => Promise.resolve({ alert }));
  }
}
