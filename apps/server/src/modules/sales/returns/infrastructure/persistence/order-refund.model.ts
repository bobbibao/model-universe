import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { ILineRefund } from '../../domain/sale-refund.policy.js';

@Table({ schema: 'payments', tableName: 'order_refund', underscored: true, updatedAt: false })
export class OrderRefundModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare orderId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
  @Column({ type: DataType.STRING(255), allowNull: false }) declare externalReference: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare merchandiseVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare shippingVnd: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
  @Column(DataType.JSONB) declare lineRefunds: ILineRefund[] | null;
}
