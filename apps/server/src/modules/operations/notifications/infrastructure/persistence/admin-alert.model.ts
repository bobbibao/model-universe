import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { AlertKind } from '../../domain/alert.policy.js';

export const ALERT_STATUSES = ['open', 'resolved'] as const;

/** Something in the shop that staff have to look at. */
@Table({ schema: 'notifications', tableName: 'admin_alert', underscored: true })
export class AdminAlertModel extends Model {
  @Column({ type: DataType.STRING(255), allowNull: false }) declare dedupeKey: string;
  @Column({ type: DataType.STRING(255), allowNull: false }) declare kind: AlertKind;
  @Column(DataType.INTEGER) declare orderId: number | null;
  @Column({ type: DataType.STRING(255), allowNull: false }) declare title: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare content: string;
  @Column({ type: DataType.STRING(255), allowNull: false, defaultValue: 'open' })
  declare status: (typeof ALERT_STATUSES)[number];
  @Column(DataType.INTEGER) declare resolvedByUserId: number | null;
}
