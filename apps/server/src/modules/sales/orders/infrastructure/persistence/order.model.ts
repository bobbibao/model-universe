import { Column, DataType, HasMany, Model, Table } from 'sequelize-typescript';
import type { IDirectSale } from '../../domain/new-order.js';
import type { CancelReason, ICancellation, ICancelRequest } from '../../domain/cancellation.policy.js';
import type { IOrder, OrderPaymentStatus, OrderStatus } from '../../domain/order.entity.js';
import { OrderItemModel } from './order-item.model.js';

/** Its times are text in the JSON. */
export interface IStoredCancelRequest extends Omit<
  ICancelRequest,
  'requestedAt' | 'decidedAt' | 'decidedByUserId' | 'decisionNote'
> {
  readonly requestedAt: string;
  readonly decidedAt?: string | null;
  readonly decidedByUserId?: number | null;
  readonly decisionNote?: string | null;
}

@Table({ schema: 'orders', tableName: 'order', underscored: true })
export class OrderModel extends Model {
  @Column(DataType.INTEGER) declare userId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: OrderStatus;
  @Column({ type: DataType.TEXT, allowNull: false }) declare paymentStatus: OrderPaymentStatus;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare subtotalVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare discountVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare shippingFeeVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare shippingDiscountVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare totalVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare prepaidVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare upfrontDueVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare cancellationFeeVnd: number;
  @Column(DataType.TEXT) declare paymentPlan: IOrder['paymentPlan'];
  @Column(DataType.TEXT) declare paymentSource: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare requiresCollectionConfirmation: boolean;
  @Column(DataType.TEXT) declare couponCode: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare recipientName: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare phone: string;
  @Column(DataType.DATE) declare paymentDueAt: Date | null;
  @Column(DataType.DATE) declare deliveredAt: Date | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare returnWindowHours: number;
  @Column(DataType.TEXT) declare fulfillmentMethod: IOrder['fulfillmentMethod'];
  @Column(DataType.DATE) declare confirmedAt: Date | null;
  @Column(DataType.INTEGER) declare confirmedByUserId: number | null;
  @Column(DataType.TEXT) declare cancelReason: CancelReason | null;
  @Column(DataType.TEXT) declare cancelNote: string | null;
  @Column(DataType.TEXT) declare cancelledBy: ICancellation['by'] | null;
  @Column(DataType.DATE) declare cancelledAt: Date | null;
  @Column(DataType.JSONB) declare cancelRequest: IStoredCancelRequest | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare salesChannel: 'WEBSITE' | 'COUNTER' | 'ASSISTED';
  @Column(DataType.INTEGER) declare createdByUserId: number | null;
  @Column(DataType.TEXT) declare directSaleKey: string | null;
  @Column(DataType.JSONB) declare directSale: IDirectSale | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare estimatedShippingFeeVnd: number;
  @Column(DataType.TEXT) declare shippingFeePayer: string | null;
  @Column(DataType.JSONB) declare shippingQuote: Record<string, unknown> | null;
  @Column(DataType.JSONB) declare meeting: Record<string, unknown> | null;
  @Column(DataType.TEXT) declare handoverCode: string | null;
  @Column(DataType.TEXT) declare freeshipCode: string | null;
  @Column(DataType.JSONB) declare benefitSnapshot: Record<string, unknown> | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare address: string;
  @Column(DataType.TEXT) declare ward: string | null;
  @Column(DataType.TEXT) declare district: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare city: string;
  @Column(DataType.TEXT) declare provinceCode: string | null;
  @Column(DataType.TEXT) declare districtCode: string | null;
  @Column(DataType.TEXT) declare communeCode: string | null;
  @Column(DataType.DOUBLE) declare latitude: number | null;
  @Column(DataType.DOUBLE) declare longitude: number | null;
  @Column(DataType.TEXT) declare note: string | null;
  @Column(DataType.TEXT) declare checkoutKey: string | null;
  @Column(DataType.TEXT) declare checkoutDigest: string | null;
  @Column(DataType.TEXT) declare utmSource: string | null;
  @Column(DataType.TEXT) declare utmMedium: string | null;
  @Column(DataType.TEXT) declare utmCampaign: string | null;
  @Column(DataType.TEXT) declare utmContent: string | null;
  @Column(DataType.TEXT) declare utmTerm: string | null;
  @Column(DataType.TEXT) declare clickId: string | null;
  @Column(DataType.TEXT) declare clickIdType: string | null;
  @Column(DataType.TEXT) declare landingPath: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false }) declare hasMarketingConsent: boolean;
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] }) declare gifts: IOrder['gifts'];
  @HasMany(() => OrderItemModel, 'orderId') declare items: OrderItemModel[];
}
