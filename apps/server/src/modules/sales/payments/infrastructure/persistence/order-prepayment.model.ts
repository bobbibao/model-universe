import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Verified upfront transfers, and the refund when a prepaid order is cancelled. */
@Table({ schema: 'payments', tableName: 'order_prepayment', underscored: true, updatedAt: false })
export class OrderPrepaymentModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare orderId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare kind: 'receipt' | 'topup' | 'refund';
  @Column({ type: DataType.INTEGER, allowNull: false }) declare amountVnd: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare externalReference: string;
  @Column(DataType.INTEGER) declare actorUserId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
}
