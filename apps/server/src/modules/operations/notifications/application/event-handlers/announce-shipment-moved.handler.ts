import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { shipmentMovedEvent } from '#events/shipping.events.js';
import { OrdersFacade } from '../../../../sales/orders/index.js';
import { ShippingFacade } from '../../../../sales/shipping/index.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../ports/notification-options.interface.js';
import { Announcer } from '../services/announcer.js';
import { parcelMovedAlert, parcelMovedNotice } from '../messages/shipment-messages.js';

type Payload = z.infer<typeof shipmentMovedEvent.schema>;

@DomainEventHandler(shipmentMovedEvent)
export class AnnounceShipmentMovedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly orders: OrdersFacade,
    private readonly shipping: ShippingFacade,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const { orderId, shipmentId, status, reason } = payload;
    // A new waybill has its own event, and one the shop cancels is no news.
    if (status === 'CREATED' || status === 'AWAITING_PICKUP' || status === 'CANCELLED') return;
    await this.announcer.announce(id, 'shipmentMoved', async () => {
      const [order, parcel] = await Promise.all([this.orders.find(orderId), this.shipping.findParcel(shipmentId)]);
      if (!order || !parcel) return {};
      const { shopUrl } = this.options;
      const move = { eventId: id, status, reason };
      return {
        customer: parcelMovedNotice(order, parcel, move, shopUrl),
        alert: parcelMovedAlert(order, parcel, move),
      };
    });
  }
}
