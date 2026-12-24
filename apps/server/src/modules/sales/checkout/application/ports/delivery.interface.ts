import type { IDeliveryAddress } from '@mu/domain';
import type { ISaleItem } from '../../../../catalog/products/index.js';
import type { IMeetingPlace } from '../../domain/meeting.policy.js';

/** What the carrier takes for a parcel. The order keeps all of it: its first waybill is packed the same way. */
export interface IDeliveryQuote extends Readonly<Record<string, unknown>> {
  readonly feeVnd: number;
  readonly carrier: { readonly carrierName: string } | null;
}

/** What checkout asks of `shipping`. Every call may ask the carrier, so none runs inside a transaction. */
export interface IDelivery {
  /** The most the carrier collects on delivery. */
  readonly codLimitVnd: number;
  /** Where customers collect orders; `null` while the shop has not set it. */
  findMeetingPlace(): Promise<IMeetingPlace | null>;
  /** The address with the names of the carrier's areas; throws when it does not know them. */
  confirmAddress(address: IDeliveryAddress): Promise<IDeliveryAddress>;
  quote(parcel: {
    readonly items: readonly { readonly item: ISaleItem; readonly quantity: number }[];
    readonly address: IDeliveryAddress;
  }): Promise<IDeliveryQuote>;
}

export const DELIVERY = Symbol('DELIVERY');
