import type { Order } from '../../domain/order.entity.js';

/** A sale staff made at the counter or on the phone. */
export interface IDirectSale {
  readonly fulfillment: 'HANDOVER' | 'DELIVERY';
  readonly payment: 'CASH' | 'BANK_TRANSFER' | 'UNPAID';
}

/** What people read about an order and no rule needs. */
export interface IOrderDetails {
  readonly salesChannel: 'WEBSITE' | 'COUNTER' | 'ASSISTED';
  readonly createdByUserId: number | null;
  readonly directSale: IDirectSale | null;
  readonly estimatedShippingFeeVnd: number;
  readonly shippingFeePayer: string | null;
  /** The carriers and the packing plan the fee was made from. */
  readonly shippingQuote: Readonly<Record<string, unknown>> | null;
  /** The handover in person and its history. */
  readonly meeting: Readonly<Record<string, unknown>> | null;
  readonly handoverCode: string | null;
  readonly freeshipCode: string | null;
  /** The voucher and rank benefit the order was placed with; what they earn the shop is for staff only. */
  readonly benefitSnapshot: Readonly<Record<string, unknown>> | null;
  readonly address: string;
  readonly ward: string | null;
  readonly district: string | null;
  readonly city: string;
  readonly provinceCode: string | null;
  readonly districtCode: string | null;
  readonly communeCode: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly note: string | null;
  readonly updatedAt: Date;
}

export interface IReadOrder {
  readonly order: Order;
  readonly details: IOrderDetails;
}

export interface IOrderReader {
  read(orderId: number): Promise<IReadOrder | null>;
}

export const ORDER_READER = Symbol('ORDER_READER');
