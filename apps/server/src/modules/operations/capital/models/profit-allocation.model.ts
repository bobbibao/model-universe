import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** How the profit of a week was divided. The database refuses to change or delete a row. */
@Table({ schema: 'capital', tableName: 'profit_allocation', underscored: true, updatedAt: false })
export class ProfitAllocationModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare weeklyProfitId: number;
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare weekStart: string;
  /** Below zero in the entry that takes another one back. The driver returns a bigint as text. */
  @Column({ type: DataType.BIGINT, allowNull: false }) declare netProfitVnd: number | string;
  @Column({ type: DataType.BIGINT, allowNull: false }) declare lossOffsetVnd: number | string;
  @Column({ type: DataType.BIGINT, allowNull: false }) declare eligibleVnd: number | string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare reinvestBps: number;
  @Column({ type: DataType.BIGINT, allowNull: false }) declare reinvestVnd: number | string;
  @Column({ type: DataType.BIGINT, allowNull: false }) declare withdrawVnd: number | string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare note: string;
  @Column(DataType.INTEGER) declare reversesId: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
}
