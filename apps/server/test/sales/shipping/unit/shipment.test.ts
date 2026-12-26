import { describe, expect, it } from 'vitest';
import {
  areAllDelivered,
  isLeftBehind,
  type ICarrierReport,
  type IShipment,
  Shipment,
  type ShipmentStatus,
} from '#modules/sales/shipping/domain/shipments/shipment.entity.js';
import { readStatus } from '#modules/sales/shipping/infrastructure/superai/superai-status.js';

const BOOKED_AT = new Date('2026-10-18T01:00:00Z');
const minutesLater = (minutes: number) => new Date(BOOKED_AT.getTime() + minutes * 60_000);

const shipmentIn = (status: ShipmentStatus, changes: Partial<IShipment> = {}): Shipment =>
  Shipment.restore({
    id: 1,
    orderId: 901,
    createdByUserId: 9,
    requestKey: 'request-1',
    mode: 'live',
    shopCode: 'MU901',
    parcelIndex: 1,
    parcelCount: 1,
    packagePlanId: null,
    carrierId: 10,
    carrierName: 'SPX',
    carrierCode: null,
    trackingNumber: 'S1',
    trackingUrl: null,
    recipient: {
      name: 'A',
      phone: '0900000000',
      address: '12 Kim Mã',
      ward: 'Kim Mã',
      district: 'Ba Đình',
      city: 'Hà Nội',
      provinceCode: '1',
      districtCode: '2',
      communeCode: '3',
      note: null,
    },
    package: {
      weightGram: 500,
      lengthCm: 10,
      widthCm: 10,
      heightCm: 10,
      fragile: true,
      declaredValueVnd: 1_000_000,
      note: null,
    },
    shippingFeeVnd: 30_000,
    codAmountVnd: 800_000,
    status,
    carrierStatus: '2',
    failureReason: null,
    lastSyncedAt: null,
    printedAt: null,
    printCount: 0,
    createdAt: BOOKED_AT,
    ...changes,
  });
const report = (code: string, reportedAt: Date | null = minutesLater(1)): ICarrierReport => ({
  ...readStatus(code),
  carrierId: null,
  carrierCode: null,
  trackingUrl: null,
  reportedAt,
});

describe('the carrier', () => {
  it('is believed whatever it reports, also when it skips steps', () => {
    const shipment = shipmentIn('AWAITING_PICKUP');
    expect(shipment.follow(report('12'), null)).toBe('DELIVERED');
    expect(shipment.follow(report('11'), null)).toBeNull();
    expect(shipment.props).toMatchObject({ status: 'DELIVERED', carrierStatus: '12' });
  });

  it('says nothing new with the same report or a status nobody knows', () => {
    const shipment = shipmentIn('IN_TRANSIT', { carrierStatus: '7' });
    expect(shipment.follow(report('7'), null)).toBeNull();
    expect(shipment.follow(report('99'), null)).toBeNull();
    expect(shipment.follow(report('8'), null)).toBe('IN_TRANSIT');
  });

  it('has not got the parcel when it reports "in transit" right after the booking', () => {
    const shipment = shipmentIn('AWAITING_PICKUP');
    expect(shipment.follow(report('23'), null)).toBe('AWAITING_PICKUP');
    expect(shipment.follow(report('23', minutesLater(20)), null)).toBeNull();
    expect(shipment.follow(report('23', minutesLater(45)), null)).toBe('IN_TRANSIT');
  });
});

describe('staff', () => {
  it('follow the steps of a delivery and give the reason of a failed one', () => {
    const shipment = shipmentIn('PICKED_UP');
    shipment.correct('DELIVERY_FAILED', 'Khách hẹn ngày mai');
    expect(shipment.props.failureReason).toBe('Khách hẹn ngày mai');
    shipment.correct('DELIVERED', null);
    expect(() => {
      shipment.correct('RETURNING', null);
    }).toThrow(expect.objectContaining({ reason: 'SHIPMENT_TRANSITION' }) as Error);
  });
});

it('is without an answer when the carrier failed or stayed silent for two minutes', () => {
  const asked = shipmentIn('CREATED', { trackingNumber: null });
  expect(() => {
    asked.requireBookingDone(minutesLater(1));
  }).toThrow(expect.objectContaining({ reason: 'WAYBILL_IN_PROGRESS' }) as Error);
  expect(asked.isUnanswered(minutesLater(1))).toBe(false);
  expect(asked.isUnanswered(minutesLater(3))).toBe(true);
  asked.leaveUnanswered('timeout');
  asked.requireBookingDone(minutesLater(1));
  expect(asked.isUnanswered(minutesLater(1))).toBe(true);
  // Staff may correct the status, but still nobody knows the code of the carrier.
  asked.correct('AWAITING_PICKUP', 'Khách hỏi');
  expect(asked.isUnanswered(minutesLater(1))).toBe(true);
});

it('counts the latest waybill of each parcel for a delivered order', () => {
  const of = (id: number, parcelIndex: number, status: ShipmentStatus) => shipmentIn(status, { id, parcelIndex }).props;
  expect(areAllDelivered([])).toBe(false);
  expect(areAllDelivered([of(1, 1, 'RETURNED'), of(2, 2, 'DELIVERED')])).toBe(false);
  expect(areAllDelivered([of(1, 1, 'RETURNED'), of(2, 2, 'DELIVERED'), of(3, 1, 'DELIVERED')])).toBe(true);
  expect(areAllDelivered([of(1, 1, 'DELIVERED'), of(2, 1, 'CANCELLED')])).toBe(true);
});

describe('of an order with two parcels', () => {
  const of = (parcelIndex: number, status: ShipmentStatus) =>
    shipmentIn(status, { id: parcelIndex, parcelIndex, parcelCount: 2 }).props;

  it('the one without a waybill has not arrived', () => {
    expect(areAllDelivered([of(1, 'DELIVERED')])).toBe(false);
    expect(areAllDelivered([of(1, 'DELIVERED'), of(2, 'CANCELLED')])).toBe(false);
    expect(areAllDelivered([of(1, 'DELIVERED'), of(2, 'DELIVERED')])).toBe(true);
  });

  it('the second is left behind until it has a waybill that counts', () => {
    expect(isLeftBehind([], 2)).toBe(false);
    expect(isLeftBehind([of(1, 'CANCELLED')], 2)).toBe(false);
    expect(isLeftBehind([of(1, 'IN_TRANSIT')], 2)).toBe(true);
    expect(isLeftBehind([of(1, 'DELIVERED'), of(2, 'CANCELLED')], 2)).toBe(true);
    expect(isLeftBehind([of(1, 'DELIVERED'), of(2, 'RETURNED')], 2)).toBe(false);
    expect(isLeftBehind([of(1, 'IN_TRANSIT')], 1)).toBe(false);
  });
});
