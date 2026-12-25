import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { ILineCost } from '../policies/order-review.policy.js';

/** What the goods of an order cost the shop, one row per version. The database refuses to change or delete one. */
@Table({ schema: 'finance', tableName: 'finance_order_review', underscored: true, updatedAt: false })
export class OrderReviewModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare orderId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare items: readonly ILineCost[];
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare costsReviewed: boolean;
  @Column({ type: DataType.TEXT, allowNull: false }) declare note: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
}
