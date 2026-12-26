import type { IShipment, Shipment, ShipmentStatus } from '../../../domain/shipments/shipment.entity.js';
import type { IStoredPlan } from '../../packing/ports/package-plan.repository.interface.js';
import type { IRecordedShipmentEvent } from '../ports/shipment.repository.interface.js';

export interface IOwnShipmentView {
  readonly id: number;
  readonly parcelIndex: number;
  readonly parcelCount: number;
  readonly status: ShipmentStatus;
  readonly carrierName: string | null;
  /** The code to give the carrier. */
  readonly trackingCode: string | null;
  readonly trackingUrl: string | null;
  readonly codAmountVnd: number;
  readonly createdAt: Date;
  /** What happened to the parcel, the latest first. */
  readonly history: readonly { readonly status: ShipmentStatus; readonly reason: string | null; readonly at: Date }[];
}

export interface IShipmentView extends Omit<IOwnShipmentView, 'history'> {
  readonly shopCode: string;
  readonly mode: 'live' | 'simulate';
  readonly carrierId: number | null;
  /** The code of SuperAI. */
  readonly trackingNumber: string | null;
  readonly shippingFeeVnd: number;
  readonly package: IShipment['package'];
  readonly recipient: IShipment['recipient'];
  readonly packagePlanId: number | null;
  readonly failureReason: string | null;
  /** The carrier never answered: look the waybill up there before trying again. */
  readonly isUnanswered: boolean;
  readonly createdByUserId: number | null;
  readonly lastSyncedAt: Date | null;
  readonly printedAt: Date | null;
  readonly history: readonly (Omit<IRecordedShipmentEvent, 'eventId' | 'shipmentId' | 'createdAt'> & {
    readonly at: Date;
  })[];
}

export interface IOrderDeliveryView {
  /** The latest waybill first, the cancelled ones too. */
  readonly shipments: readonly IShipmentView[];
  /** `null`: staff measure the package themselves. */
  readonly plan: IStoredPlan | null;
}

const latestFirst = <T extends { readonly createdAt: Date }>(events: readonly T[]): T[] => events.toReversed();

const common = (shipment: IShipment) => ({
  id: shipment.id,
  parcelIndex: shipment.parcelIndex,
  parcelCount: shipment.parcelCount,
  status: shipment.status,
  carrierName: shipment.carrierName,
  trackingCode: shipment.carrierCode ?? shipment.trackingNumber,
  trackingUrl: shipment.trackingUrl,
  codAmountVnd: shipment.codAmountVnd,
  createdAt: shipment.createdAt,
});

export const toOwnShipmentView = (
  shipment: IShipment,
  events: readonly IRecordedShipmentEvent[],
): IOwnShipmentView => ({
  ...common(shipment),
  history: latestFirst(events.filter(({ isApplied }) => isApplied)).map(({ status, reason, createdAt }) => ({
    status,
    reason: status === 'DELIVERY_FAILED' ? reason : null,
    at: createdAt,
  })),
});

export const toShipmentView = (
  { props: shipment, isUnanswered }: Pick<Shipment, 'props'> & { readonly isUnanswered: boolean },
  events: readonly IRecordedShipmentEvent[],
): IShipmentView => ({
  ...common(shipment),
  shopCode: shipment.shopCode,
  mode: shipment.mode,
  carrierId: shipment.carrierId,
  trackingNumber: shipment.trackingNumber,
  shippingFeeVnd: shipment.shippingFeeVnd,
  package: shipment.package,
  recipient: shipment.recipient,
  packagePlanId: shipment.packagePlanId,
  failureReason: shipment.failureReason,
  isUnanswered,
  createdByUserId: shipment.createdByUserId,
  lastSyncedAt: shipment.lastSyncedAt,
  printedAt: shipment.printedAt,
  history: latestFirst(events).map(({ status, isApplied, reason, carrierStatus, actorUserId, details, createdAt }) => ({
    status,
    isApplied,
    reason,
    carrierStatus,
    actorUserId,
    details,
    at: createdAt,
  })),
});
