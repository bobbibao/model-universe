import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** How much people searched for a word on a day, 0 to 100. */
@Table({ schema: 'market', tableName: 'market_trend_point', underscored: true })
export class TrendPointModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare keyword: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare geo: string;
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare date: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare interest: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare source: string;
}
