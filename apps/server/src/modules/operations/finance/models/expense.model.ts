import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { CostBasis, CostCategory, PaymentMethod } from '../policies/expense.policy.js';

/** Payments the shop books by itself. */
export type ExpenseSource = 'buyback';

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
  /** Older entries do not say. */
  @Column(DataType.TEXT) declare paymentMethod: PaymentMethod | null;
  /** An invoice or a contract; the payments of one share it. */
  @Column(DataType.TEXT) declare documentCode: string | null;
  @Column(DataType.TEXT) declare bankReference: string | null;
  /** The payment of another module this entry was made of. */
  @Column(DataType.TEXT) declare sourceType: ExpenseSource | null;
  @Column(DataType.INTEGER) declare sourceId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare note: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
}
