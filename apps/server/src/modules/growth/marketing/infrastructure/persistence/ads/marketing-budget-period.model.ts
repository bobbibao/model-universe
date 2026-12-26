import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'marketing', tableName: 'marketing_budget_period', underscored: true })
export class MarketingBudgetPeriodModel extends Model {
  /** `YYYY-MM` in Vietnam. */
  @Column({ type: DataType.TEXT, allowNull: false }) declare period: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare capVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare reservedVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare spentVnd: number;
}
