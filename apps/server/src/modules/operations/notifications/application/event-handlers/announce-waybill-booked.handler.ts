import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { waybillBookedEvent } from '#events/shipping.events.js';
import { OrdersFacade } from '../../../../sales/orders/index.js';
import { ShippingFacade } from '../../../../sales/shipping/index.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../ports/notification-options.interface.js';
import { Announcer } from '../services/announcer.js';
import { waybillAlert, waybillNotice } from '../messages/shipment-messages.js';

type Payload = z.infer<typeof waybillBookedEvent.schema>;

@DomainEventHandler(waybillBookedEvent)
export class AnnounceWaybillBookedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly orders: OrdersFacade,
    private readonly shipping: ShippingFacade,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const { orderId, shipmentId } = payload;
    await this.announcer.announce(id, 'waybillBooked', async () => {
      const [order, parcel] = await Promise.all([this.orders.find(orderId), this.shipping.findParcel(shipmentId)]);
      if (!order || !parcel) return {};
      const { shopUrl } = this.options;
      return {
        customer: waybillNotice(order, parcel, shipmentId, shopUrl),
        alert: waybillAlert(order, parcel, shipmentId),
      };
    });
  }
}
