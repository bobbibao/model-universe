import { ConflictError } from '#common/domain/errors.js';

export const SHIPMENT_STATUSES = [
  /** The carrier is being asked for a waybill, or never said whether it made one. */
  'CREATED',
  'AWAITING_PICKUP',
  'PICKED_UP',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'DELIVERY_FAILED',
  'RETURNING',
  'RETURNED',
  'EXCEPTION',
  'CANCELLED',
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

/** What staff may enter by hand. A carrier is believed whatever it reports. */
const NEXT_STATUSES: Readonly<Record<ShipmentStatus, readonly ShipmentStatus[]>> = {
  CREATED: ['AWAITING_PICKUP', 'PICKED_UP', 'CANCELLED'],
  AWAITING_PICKUP: ['PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED', 'RETURNING', 'EXCEPTION'],
  IN_TRANSIT: ['OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED', 'RETURNING', 'EXCEPTION'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'DELIVERY_FAILED', 'IN_TRANSIT', 'RETURNING', 'EXCEPTION'],
  DELIVERY_FAILED: ['OUT_FOR_DELIVERY', 'IN_TRANSIT', 'RETURNING', 'DELIVERED', 'EXCEPTION'],
  RETURNING: ['RETURNED', 'EXCEPTION'],
  EXCEPTION: ['RETURNING', 'RETURNED', 'DELIVERED'],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
};

export const FINAL_STATUSES: readonly ShipmentStatus[] = ['DELIVERED', 'RETURNED', 'CANCELLED'];
/** Its parcel can get another waybill. */
export const GONE_STATUSES: readonly ShipmentStatus[] = ['CANCELLED', 'RETURNED'];
export const AT_SHOP: readonly ShipmentStatus[] = ['CREATED', 'AWAITING_PICKUP'];

const MINUTE_MS = 60_000;
/** A carrier answers within seconds; a request older than this will not be answered any more. */
const BOOKING_MS = 2 * MINUTE_MS;
const ACCEPTANCE_MS = 30 * MINUTE_MS;

/** The parcel as it goes to the carrier. */
export interface IPackage {
  readonly weightGram: number;
  readonly lengthCm: number;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly fragile: boolean;
  readonly declaredValueVnd: number;
  readonly note: string | null;
}

/** Who received this waybill, whatever becomes of the order's address. */
export interface IShipmentRecipient {
  readonly name: string;
  readonly phone: string;
  readonly address: string;
  readonly ward: string | null;
  readonly district: string | null;
  readonly city: string;
  readonly provinceCode: string | null;
  readonly districtCode: string | null;
  readonly communeCode: string | null;
  readonly note: string | null;
}

/** One waybill of one parcel. */
export interface IShipment {
  readonly id: number;
  readonly orderId: number;
  /** `null`: the server made it after staff confirmed the order. */
  readonly createdByUserId: number | null;
  readonly requestKey: string;
  readonly mode: 'live' | 'simulate';
  /** The shop's own code, printed on the label: MU901, or MU901-K2 for the second parcel. */
  readonly shopCode: string;
  readonly parcelIndex: number;
  readonly parcelCount: number;
  readonly packagePlanId: number | null;
  readonly carrierId: number | null;
  readonly carrierName: string | null;
  /** The code of the carrier itself, which can come minutes after that of SuperAI. */
  readonly carrierCode: string | null;
  /** The code of SuperAI; `null` until it answers. */
  readonly trackingNumber: string | null;
  readonly trackingUrl: string | null;
  readonly recipient: IShipmentRecipient;
  readonly package: IPackage;
  readonly shippingFeeVnd: number;
  readonly codAmountVnd: number;
  readonly status: ShipmentStatus;
  /** The status in the carrier's own words. */
  readonly carrierStatus: string | null;
  readonly failureReason: string | null;
  readonly lastSyncedAt: Date | null;
  /** When its label was printed last. */
  readonly printedAt: Date | null;
  readonly printCount: number;
  readonly createdAt: Date;
}

/** What the carrier says about a waybill now. */
export interface ICarrierReport {
  /** `null` for a status nobody has explained. */
  readonly status: ShipmentStatus | null;
  readonly carrierStatus: string;
  /** Some carriers report "in transit" the moment they accept a waybill, long before a courier comes. */
  readonly isMaybeAcceptance: boolean;
  readonly carrierId: number | null;
  readonly carrierCode: string | null;
  readonly trackingUrl: string | null;
  readonly reportedAt: Date | null;
}

export interface IBooking {
  readonly trackingNumber: string;
  readonly carrierId: number | null;
  readonly carrierName: string;
  readonly carrierCode: string | null;
  readonly trackingUrl: string | null;
  readonly carrierStatus: string;
  readonly shippingFeeVnd: number;
}

export class Shipment {
  private constructor(private current: IShipment) {}

  static restore(shipment: IShipment): Shipment {
    return new Shipment(shipment);
  }

  get props(): IShipment {
    return this.current;
  }

  get isFinal(): boolean {
    return FINAL_STATUSES.includes(this.current.status);
  }

  get isAtShop(): boolean {
    return AT_SHOP.includes(this.current.status);
  }

  /** The carrier has a waybill that can be asked about or cancelled. */
  get isLive(): boolean {
    return this.current.mode === 'live' && this.current.trackingNumber !== null;
  }

  /** The carrier may answer any moment. */
  private isBeingBooked(now: Date): boolean {
    const isAsked = now.getTime() - this.current.createdAt.getTime() < BOOKING_MS;
    return this.isWithoutAnswer && this.current.failureReason === null && isAsked;
  }

  /** Nobody may change it before the carrier has answered. */
  requireBookingDone(now: Date): void {
    if (this.isBeingBooked(now))
      throw new ConflictError('The carrier is making this waybill now. Try again in two minutes.', {
        reason: 'WAYBILL_IN_PROGRESS',
        isRetryable: true,
      });
  }

  /** Nobody knows whether the carrier made the waybill: staff look it up there before they try again. */
  isUnanswered(now: Date): boolean {
    return this.isWithoutAnswer && !this.isBeingBooked(now);
  }

  private get isWithoutAnswer(): boolean {
    return this.isAtShop && this.current.trackingNumber === null;
  }

  book(booking: IBooking): void {
    this.current = { ...this.current, ...booking, status: 'AWAITING_PICKUP', failureReason: null };
  }

  leaveUnanswered(reason: string): void {
    this.current = { ...this.current, failureReason: reason };
  }

  /** The carrier can take minutes to give the parcel its code. */
  learnCarrierCode({ carrierId, carrierCode, trackingUrl }: ICarrierReport): void {
    if (carrierCode && carrierCode !== this.current.carrierCode)
      this.current = { ...this.current, carrierCode, trackingUrl, carrierId: carrierId ?? this.current.carrierId };
  }

  /** Staff correct the status, or play the carrier for a simulated waybill. */
  correct(status: ShipmentStatus, reason: string | null): void {
    if (!NEXT_STATUSES[this.current.status].includes(status))
      throw new ConflictError(`A waybill in ${this.current.status} cannot become ${status}.`, {
        reason: 'SHIPMENT_TRANSITION',
      });
    this.moveTo(status, reason);
  }

  /** Answers with the status it now has, or `null` when the report changes nothing. */
  follow(report: ICarrierReport, reason: string | null): ShipmentStatus | null {
    if (report.status === null || this.isFinal) return null;
    const status = this.isAtShop && this.isOnlyAccepted(report) ? 'AWAITING_PICKUP' : report.status;
    if (status === this.current.status && report.carrierStatus === this.current.carrierStatus) return null;
    this.moveTo(status, reason);
    this.current = { ...this.current, carrierStatus: report.carrierStatus };
    return status;
  }

  /** The same report again, well after the booking, means the parcel left without a pickup report. */
  private isOnlyAccepted({ isMaybeAcceptance, carrierStatus, reportedAt }: ICarrierReport): boolean {
    const isLaterRepeat =
      carrierStatus === this.current.carrierStatus &&
      reportedAt !== null &&
      reportedAt.getTime() - this.current.createdAt.getTime() > ACCEPTANCE_MS;
    return isMaybeAcceptance && !isLaterRepeat;
  }

  private moveTo(status: ShipmentStatus, reason: string | null): void {
    this.current = {
      ...this.current,
      status,
      ...(status === 'DELIVERY_FAILED' && { failureReason: reason }),
    };
  }
}

/** Other parcels of the order have a waybill and this one never got one that counted. One that came back did. */
export const isLeftBehind = (
  shipments: readonly Pick<IShipment, 'parcelIndex' | 'status'>[],
  parcelIndex: number,
): boolean => {
  const sent = shipments.filter(({ status }) => status !== 'CANCELLED');
  return sent.length > 0 && sent.every((shipment) => shipment.parcelIndex !== parcelIndex);
};

/**
 * Whether every parcel arrived, also those that have no waybill yet; of a parcel sent twice the latest waybill counts.
 */
export const areAllDelivered = (shipments: readonly IShipment[]): boolean => {
  const latest = new Map<number, IShipment>();
  for (const shipment of shipments.toSorted((a, b) => a.id - b.id))
    if (shipment.status !== 'CANCELLED') latest.set(shipment.parcelIndex, shipment);
  const parcels = [...latest.values()];
  const parcelCount = Math.max(1, ...parcels.map((shipment) => shipment.parcelCount));
  return parcels.length >= parcelCount && parcels.every(({ status }) => status === 'DELIVERED');
};
