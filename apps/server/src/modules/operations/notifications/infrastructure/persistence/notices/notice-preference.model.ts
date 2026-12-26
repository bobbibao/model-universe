import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { NoticeTopic } from '../../../domain/notices/notice-topic.policy.js';

/** How a customer hears about one topic, once it is not the default any more. */
@Table({ schema: 'notifications', tableName: 'notification_preference', underscored: true, timestamps: false })
export class NoticePreferenceModel extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true }) declare userId: number;
  @Column({ type: DataType.TEXT, primaryKey: true }) declare topic: NoticeTopic;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare hasEmail: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare hasInbox: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare hasPush: boolean;
}
