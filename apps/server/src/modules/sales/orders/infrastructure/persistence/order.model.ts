import { Column, DataType, HasMany, Model, Table } from 'sequelize-typescript';
import type { IOrder, OrderPaymentStatus, OrderStatus } from '../../domain/order.entity.js';
import { OrderItemModel } from './order-item.model.js';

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
  @HasMany(() => OrderItemModel, 'orderId') declare items: OrderItemModel[];
}
