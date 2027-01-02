import type { Mailbox } from '#common/application/mailer.interface.js';
import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { DeliveryChannel, DeliverySource, DeliveryStatus } from '../../../domain/delivery.policy.js';

/** A message on its way out. `skipped`: the channel is not configured; staff can send it again once it is. */
@Table({ schema: 'notifications', tableName: 'notification_delivery', underscored: true })
export class DeliveryModel extends Model {
  @Column({ type: DataType.DATE, allowNull: false }) declare scheduledAt: Date;
  @Column({ type: DataType.STRING(255), allowNull: false }) declare channel: DeliveryChannel;
  @Column({ type: DataType.STRING(255), allowNull: false }) declare sourceType: DeliverySource;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare sourceId: number;
  /** An email address, the topic whose Telegram group gets it, or the id of a push subscription. */
  @Column({ type: DataType.STRING(255), allowNull: false }) declare recipient: string;
  /** The Telegram group that took it, or the address of the customer whose browser it is. */
  @Column(DataType.TEXT) declare recipientName: string | null;
  @Column({ type: DataType.STRING(255), allowNull: false }) declare subject: string;
  /** The HTML of an email, or the JSON of a chat or push message. */
  @Column({ type: DataType.TEXT, allowNull: false }) declare body: string;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'general' }) declare mailbox: Mailbox;
  @Column({ type: DataType.STRING(255), allowNull: false, defaultValue: 'pending' })
  declare status: DeliveryStatus;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare attemptCount: number;
  @Column(DataType.STRING(255)) declare providerMessageId: string | null;
  @Column(DataType.TEXT) declare lastError: string | null;
  @Column(DataType.DATE) declare sentAt: Date | null;
}
