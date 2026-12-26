import { Query } from '@nestjs/cqrs';
import type { IParcelLabel } from '../../../../domain/labels/print-batch.js';
import type { PrintState } from '../../../shipments/ports/shipment.repository.interface.js';

/** A paid order with parcels that have no waybill yet, also one whose other parcels left, so that nothing waits unnoticed. */
export interface IOrderWithoutWaybill {
  readonly orderId: number;
  readonly orderCode: string;
  readonly isPlanned: boolean;
  /** Its other parcels left already. */
  readonly isOnItsWay: boolean;
  readonly missingParcels: number;
  readonly recipientName: string;
  readonly address: string;
}

export interface IPrintQueue {
  readonly labels: readonly IParcelLabel[];
  readonly ordersWithoutWaybill: readonly IOrderWithoutWaybill[];
  /** Of all days. */
  readonly counts: { readonly unprinted: number; readonly printed: number };
}

/** What staff print at the end of the day. `day`: of the shop, when the waybills were made; `null` for any. */
export class GetPrintQueueQuery extends Query<IPrintQueue> {
  constructor(
    readonly state: PrintState,
    readonly day: string | null,
  ) {
    super();
  }
}
