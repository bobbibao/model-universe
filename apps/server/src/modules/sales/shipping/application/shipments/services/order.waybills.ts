import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { type IWaybills, OrdersFacade, type WaybillState } from '../../../../orders/index.js';
import { GONE_STATUSES, type Shipment } from '../../../domain/shipments/shipment.entity.js';
import { type IShipmentRepository, SHIPMENT_REPOSITORY } from '../ports/shipment.repository.interface.js';
import { WaybillCanceller } from './waybill.canceller.js';

/** Tells orders whether they can still be cancelled, and takes their waybills back when they are. */
@Injectable()
export class OrderWaybills implements IWaybills, OnModuleInit {
  constructor(
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    private readonly orders: OrdersFacade,
    private readonly canceller: WaybillCanceller,
  ) {}

  onModuleInit(): void {
    this.orders.registerWaybills(this);
  }

  async stateOf(orderId: number, transaction?: ITransaction): Promise<WaybillState> {
    const active = await this.listActive(orderId, transaction);
    if (active.length === 0) return 'none';
    return active.every(({ isAtShop }) => isAtShop) ? 'at_shop' : 'picked_up';
  }

  async cancelAll(orderId: number, reason: string): Promise<void> {
    for (const shipment of await this.listActive(orderId)) {
      if (shipment.isUnanswered(new Date()))
        throw new ConflictError(
          'Nobody knows whether the carrier made a waybill: look it up there and cancel it first.',
          {
            reason: 'WAYBILL_UNANSWERED',
          },
        );
      await this.canceller.cancel(shipment, reason, null);
    }
  }

  private async listActive(orderId: number, transaction?: ITransaction): Promise<Shipment[]> {
    const shipments = await this.shipments.listOfOrder(orderId, transaction);
    return shipments.filter(({ props }) => !GONE_STATUSES.includes(props.status));
  }
}
