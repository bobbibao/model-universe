import type { ITransaction } from '#common/application/unit-of-work.interface.js';

/**
 * `none`: no parcel has a waybill. `at_shop`: a waybill exists and can still be cancelled. `picked_up`: the carrier has
 * a parcel, or had it.
 */
export type WaybillState = 'none' | 'at_shop' | 'picked_up';

/** What orders need of the delivery. */
export interface IWaybills {
  stateOf(orderId: number, transaction?: ITransaction): Promise<WaybillState>;
  /** Cancels every waybill with its carrier. Never inside a transaction. */
  cancelAll(orderId: number, reason: string): Promise<void>;
}

export const WAYBILLS = Symbol('WAYBILLS');
