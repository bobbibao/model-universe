import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'marketing', tableName: 'ad_metric_daily', underscored: true })
export class AdMetricDailyModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare adRef: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare platform: string;
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare date: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare impressions: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare clicks: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare spendVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare conversions: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare conversionValueVnd: number;
}
