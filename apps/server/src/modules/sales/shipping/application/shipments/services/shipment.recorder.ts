import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { INewDomainEvent } from '#common/application/events/domain-event.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { shipmentMovedEvent } from '#events/shipping.events.js';
import { OrdersFacade } from '../../../../orders/index.js';
import { areAllDelivered, type Shipment, type ShipmentStatus } from '../../../domain/shipments/shipment.entity.js';
import {
  type IShipmentEvent,
  type IShipmentRepository,
  SHIPMENT_REPOSITORY,
} from '../ports/shipment.repository.interface.js';

export interface IShipmentChange extends Omit<IShipmentEvent, 'status' | 'isApplied'> {
  /** What was said; the waybill may make something else of it. */
  readonly status: ShipmentStatus;
  /** Answers with the status it led to, or `null` when it changed nothing. */
  readonly apply: (shipment: Shipment) => ShipmentStatus | null;
  /** Told once with this change. */
  readonly events?: readonly INewDomainEvent[];
}

const LEFT_THE_SHOP: readonly ShipmentStatus[] = ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'];

/** Writes what happened to a parcel, and lets its order follow. */
@Injectable()
export class ShipmentRecorder {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly orders: OrdersFacade,
  ) {}

  record({ props: { id, orderId } }: Shipment, change: IShipmentChange): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      // The order first, like everybody else.
      await this.orders.lock([orderId], transaction);
      const shipment = await this.shipments.lock(id, transaction);
      if (!shipment) throw new NotFoundError('The requested record was not found.');
      const before = shipment.props.status;
      const { apply, events = [], status: said, ...entry } = change;
      const status = apply(shipment);
      const event = { ...entry, status: status ?? said, isApplied: status !== null };
      if (!(await this.shipments.addEvent(id, event, transaction))) return;
      if (events.length > 0) await this.events.publish(events, { transaction });
      if (status === null) return;
      await this.shipments.save(shipment, transaction);
      if (status === before) return;
      await this.moveOrder(orderId, status, change.actorUserId, transaction);
      const { reason } = change;
      await this.events.publish([shipmentMovedEvent.of({ orderId, shipmentId: id, status, reason })], { transaction });
    });
  }

  /** The first parcel that leaves ships the order; the last one that arrives delivers it. */
  private async moveOrder(
    orderId: number,
    status: ShipmentStatus,
    actorUserId: number | null,
    transaction: ITransaction,
  ): Promise<void> {
    const order = await this.orders.find(orderId, transaction);
    if (order?.status === 'PROCESSING' && LEFT_THE_SHOP.includes(status))
      await this.orders.moveOn(orderId, 'SHIPPED', actorUserId, transaction);
    if (status !== 'DELIVERED' || (order?.status !== 'PROCESSING' && order?.status !== 'SHIPPED')) return;
    const shipments = await this.shipments.listOfOrder(orderId, transaction);
    if (areAllDelivered(shipments.map(({ props }) => props)))
      await this.orders.moveOn(orderId, 'DELIVERED', actorUserId, transaction);
  }
}
