import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'marketing', tableName: 'post_metric_daily', underscored: true })
export class PostMetricDailyModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare postRef: string;
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare date: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare impressions: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare reach: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare engagements: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare clicks: number;
}
