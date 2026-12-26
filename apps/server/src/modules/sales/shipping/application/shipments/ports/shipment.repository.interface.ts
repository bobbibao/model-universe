import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IShipment, Shipment, ShipmentStatus } from '../../../domain/shipments/shipment.entity.js';

export type NewShipment = Pick<
  IShipment,
  | 'orderId'
  | 'createdByUserId'
  | 'requestKey'
  | 'mode'
  | 'shopCode'
  | 'parcelIndex'
  | 'parcelCount'
  | 'packagePlanId'
  | 'carrierId'
  | 'carrierName'
  | 'recipient'
  | 'package'
  | 'codAmountVnd'
>;

/** One line of the history of a waybill. The table refuses changes. */
export interface IShipmentEvent {
  /** The same report has the same id, so it is kept once. */
  readonly eventId: string;
  readonly status: ShipmentStatus;
  /** `false`: it came too late, or said nothing new. */
  readonly isApplied: boolean;
  readonly reason: string | null;
  readonly carrierStatus: string | null;
  /** `null`: the carrier or the server. */
  readonly actorUserId: number | null;
  readonly details: Readonly<Record<string, unknown>>;
}

export interface IRecordedShipmentEvent extends IShipmentEvent {
  readonly shipmentId: number;
  readonly createdAt: Date;
}

/** Which labels of the parcels at the shop. */
export const PRINT_STATES = ['unprinted', 'printed', 'all'] as const;
export type PrintState = (typeof PRINT_STATES)[number];

export interface IPrintQueueFilter {
  readonly state: PrintState;
  /** Waybills made from the first moment until just before the second. */
  readonly made?: { readonly from: Date; readonly to: Date } | undefined;
}

export interface IShipmentRepository {
  add(shipment: NewShipment, transaction: ITransaction): Promise<number>;
  find(id: number): Promise<Shipment | null>;
  findByRequestKey(requestKey: string, transaction: ITransaction): Promise<Shipment | null>;
  findByTrackingNumber(trackingNumber: string): Promise<Shipment | null>;
  /** Lock the order first. */
  lock(id: number, transaction: ITransaction): Promise<Shipment | null>;
  /** All waybills of the order, the cancelled ones too, the oldest first. */
  listOfOrder(orderId: number, transaction?: ITransaction): Promise<Shipment[]>;
  /** The oldest first; those that do not exist are left out. */
  list(ids: readonly number[]): Promise<Shipment[]>;
  /** The same, and nobody else changes them until the transaction ends. */
  lockAll(ids: readonly number[], transaction: ITransaction): Promise<Shipment[]>;
  /** Waybills of parcels that are still at the shop, the oldest first. */
  listAtShop(filter: IPrintQueueFilter, limit: number): Promise<Shipment[]>;
  countAtShop(): Promise<Readonly<Record<Exclude<PrintState, 'all'>, number>>>;
  /** By order, how many of its parcels have a waybill; orders without one are left out. */
  countParcelsWithWaybill(orderIds: readonly number[]): Promise<ReadonlyMap<number, number>>;
  /** By order, how many parcels never got a waybill that counts; orders without any waybill are left out. */
  countLeftBehind(orderIds: readonly number[]): Promise<ReadonlyMap<number, number>>;
  markPrinted(ids: readonly number[], printBatchId: number, now: Date, transaction: ITransaction): Promise<void>;
  /** Of these orders those where every parcel has, or had, a waybill. */
  listFullyBooked(orderIds: readonly number[]): Promise<ReadonlySet<number>>;
  /** Live waybills nobody asked about since then, the longest first. */
  listToSync(syncedBefore: Date, limit: number): Promise<Shipment[]>;
  save(shipment: Shipment, transaction: ITransaction): Promise<void>;
  /** Notes that the carrier is asked now; `false` when somebody asked it since then. */
  claimSync(id: number, askedBefore: Date): Promise<boolean>;
  /** Only for a request the carrier refused: there never was a waybill. */
  remove(id: number, transaction: ITransaction): Promise<void>;
  /** Answers `false` when this event is known already. */
  addEvent(shipmentId: number, event: IShipmentEvent, transaction: ITransaction): Promise<boolean>;
  /** The history of these waybills, the oldest first. */
  listEvents(shipmentIds: readonly number[]): Promise<IRecordedShipmentEvent[]>;
}

export const SHIPMENT_REPOSITORY = Symbol('SHIPMENT_REPOSITORY');
