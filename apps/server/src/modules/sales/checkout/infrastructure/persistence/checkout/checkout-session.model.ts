import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { ICartItem } from '../../../domain/cart/cart.js';
import type { ICheckoutRequest, IDeliveryPlan } from '../../../domain/checkout/checkout-request.js';
import type { CheckoutStatus } from '../../../domain/checkout/checkout-session.entity.js';
import type { ICartAmounts } from '../../../domain/checkout/order-totals.js';

@Table({ schema: 'checkout', tableName: 'checkout_session', underscored: true })
export class CheckoutSessionModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.JSONB, allowNull: false }) declare payload: ICheckoutRequest & {
    readonly plan: IDeliveryPlan;
  };
  @Column(DataType.JSONB) declare shippingQuote: Record<string, unknown> | null;
  @Column(DataType.JSONB) declare attribution: Record<string, unknown> | null;
  @Column(DataType.JSONB) declare consent: { readonly marketing?: boolean } | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare paymentPlan: string;
  @Column(DataType.INTEGER) declare depositVnd: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare totalVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare upfrontDueVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare depositAmountVnd: number;
  @Column(DataType.JSONB) declare breakdown: ICartAmounts | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: CheckoutStatus;
  @Column({ type: DataType.DATE, allowNull: false }) declare expiresAt: Date;
  @Column(DataType.JSONB) declare stockHolds: readonly ICartItem[] | null;
  @Column(DataType.DATE) declare holdReleasedAt: Date | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare paidVnd: number;
  @Column(DataType.TEXT) declare paymentReference: string | null;
  @Column(DataType.INTEGER) declare orderId: number | null;
  @Column(DataType.TEXT) declare failureReason: string | null;
  @Column(DataType.DATE) declare lastCheckedAt: Date | null;
}
