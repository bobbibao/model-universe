import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { CostBasis, CostCategory } from '../policies/expense.policy.js';

/** Money the shop spent, with its cost type as it was that day. The database refuses to change or delete a row. */
@Table({ schema: 'finance', tableName: 'finance_expense', underscored: true, updatedAt: false })
export class ExpenseModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare costTypeId: number;
  @Column(DataType.INTEGER) declare orderId: number | null;
  /** The entry this one takes back. */
  @Column(DataType.INTEGER) declare reversesId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestDigest: string;
  @Column({ type: DataType.DATE, allowNull: false }) declare incurredAt: Date;
  @Column({ type: DataType.TEXT, allowNull: false }) declare nameSnapshot: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare categorySnapshot: CostCategory;
  @Column({ type: DataType.TEXT, allowNull: false }) declare basisSnapshot: CostBasis;
  @Column({ type: DataType.TEXT, allowNull: false }) declare unitSnapshot: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare typeVersion: number;
  /** The driver returns decimals and bigints as text. */
  @Column({ type: DataType.DECIMAL(14, 3), allowNull: false }) declare quantity: number | string;
  @Column({ type: DataType.BIGINT, allowNull: false }) declare unitCostVnd: number | string;
  @Column({ type: DataType.BIGINT, allowNull: false }) declare amountVnd: number | string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare note: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
}
