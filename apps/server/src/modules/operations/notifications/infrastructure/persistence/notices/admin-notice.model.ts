import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { NoticeSeverity } from '../../../domain/deliveries/delivery.policy.js';

/** What the agent and the ads did, for every admin to know. */
@Table({ schema: 'notifications', tableName: 'admin_notification', underscored: true, updatedAt: false })
export class AdminNoticeModel extends Model {
  @Column({ type: DataType.STRING(255), allowNull: false }) declare subject: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare message: string;
  @Column({ type: DataType.STRING(255), allowNull: false }) declare severity: NoticeSeverity;
  @Column(DataType.STRING(255)) declare dedupeKey: string | null;
  /** To how many addresses and groups it goes; 0 when it is only shown, as a repeated one or one over the daily cap. */
  @Column({ type: DataType.INTEGER, allowNull: false }) declare recipients: number;
}
