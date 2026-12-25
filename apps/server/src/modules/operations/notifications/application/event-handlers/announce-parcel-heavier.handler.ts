import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { parcelHeavierEvent } from '#events/shipping.events.js';
import { ShippingFacade } from '../../../../sales/shipping/index.js';
import { Announcer } from '../services/announcer.js';
import { parcelHeavierAlert } from '../messages/shipment-messages.js';

type Payload = z.infer<typeof parcelHeavierEvent.schema>;

@DomainEventHandler(parcelHeavierEvent)
export class AnnounceParcelHeavierHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly shipping: ShippingFacade,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'parcelHeavier', async () => {
      const parcel = await this.shipping.findParcel(payload.shipmentId);
      return parcel ? { alert: parcelHeavierAlert(parcel, payload) } : {};
    });
  }
}
