import { Column, DataType, Model, Table } from 'sequelize-typescript';

export type BudgetEntryKind = 'reserve' | 'release' | 'spend';

/** Append-only. */
@Table({ schema: 'marketing', tableName: 'marketing_budget_entry', underscored: true, updatedAt: false })
export class MarketingBudgetEntryModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare periodId: number;
  @Column(DataType.TEXT) declare adRef: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare kind: BudgetEntryKind;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare amountVnd: number;
  @Column(DataType.INTEGER) declare agentActionId: number | null;
}
