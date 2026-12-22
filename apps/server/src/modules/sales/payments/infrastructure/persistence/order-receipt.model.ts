import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** The cash on delivery of a delivered order, confirmed once. */
@Table({ schema: 'payments', tableName: 'order_receipt', underscored: true, updatedAt: false })
export class OrderReceiptModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare orderId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare amountVnd: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare externalReference: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
}
