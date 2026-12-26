import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { Topic } from '../../../domain/alerts/alert.policy.js';

/** The Telegram group that follows a topic; `main` gets the topics without a group of their own. */
@Table({ schema: 'notifications', tableName: 'telegram_group', underscored: true, timestamps: false })
export class TelegramGroupModel extends Model {
  @Column({ type: DataType.TEXT, primaryKey: true }) declare topic: Topic | 'main';
  @Column({ type: DataType.TEXT, allowNull: false }) declare chatId: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare title: string;
  @Column({ type: DataType.DATE, allowNull: false }) declare linkedAt: Date;
}
