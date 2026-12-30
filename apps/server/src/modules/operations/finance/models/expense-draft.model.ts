import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** What the shop is going to pay. Paid, it names its entry in the books. */
@Table({ schema: 'finance', tableName: 'finance_expense_draft', underscored: true })
export class ExpenseDraftModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare costTypeId: number;
  @Column(DataType.INTEGER) declare orderId: number | null;
  /** The driver returns decimals and bigints as text. */
  @Column({ type: DataType.DECIMAL(14, 3), allowNull: false }) declare quantity: number | string;
  @Column({ type: DataType.BIGINT, allowNull: false }) declare unitCostVnd: number | string;
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare plannedOn: string;
  @Column(DataType.TEXT) declare documentCode: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare note: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  @Column(DataType.INTEGER) declare expenseId: number | null;
  @Column(DataType.DATE) declare removedAt: Date | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
}
