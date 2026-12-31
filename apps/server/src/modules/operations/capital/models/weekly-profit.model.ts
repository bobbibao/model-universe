import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** What a week earned, one row per version. The database refuses to change or delete a row. */
@Table({ schema: 'capital', tableName: 'weekly_profit', underscored: true, updatedAt: false })
export class WeeklyProfitModel extends Model {
  /** A Monday. */
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare weekStart: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  /** The driver returns a bigint as text. */
  @Column({ type: DataType.BIGINT, allowNull: false }) declare netProfitVnd: number | string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare source: 'REPORT' | 'MANUAL';
  @Column({ type: DataType.TEXT, allowNull: false }) declare note: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
}
