import type { Mailbox } from '#common/application/mailer.interface.js';
import { Column, DataType, Model, Table } from 'sequelize-typescript';

export const DELIVERY_CHANNELS = ['email', 'telegram', 'push'] as const;
export const DELIVERY_STATUSES = ['pending', 'sending', 'sent', 'failed', 'skipped', 'cancelled'] as const;
/** `customer_notification`, `admin_alert` and `admin_notification` are the tables the message belongs to. */
export type DeliverySource = 'customer_notification' | 'admin_alert' | 'admin_notification';

/** A message on its way out. `skipped`: the channel is not configured; staff can send it again once it is. */
@Table({ schema: 'notifications', tableName: 'notification_delivery', underscored: true })
export class DeliveryModel extends Model {
  @Column({ type: DataType.DATE, allowNull: false }) declare scheduledAt: Date;
  @Column({ type: DataType.STRING(255), allowNull: false }) declare channel: (typeof DELIVERY_CHANNELS)[number];
  @Column({ type: DataType.STRING(255), allowNull: false }) declare sourceType: DeliverySource;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare sourceId: number;
  /** An email address, the topic whose Telegram group gets it, or the id of a push subscription. */
  @Column({ type: DataType.STRING(255), allowNull: false }) declare recipient: string;
  @Column({ type: DataType.STRING(255), allowNull: false }) declare subject: string;
  /** The HTML of an email, or the JSON of a chat or push message. */
  @Column({ type: DataType.TEXT, allowNull: false }) declare body: string;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'general' }) declare mailbox: Mailbox;
  @Column({ type: DataType.STRING(255), allowNull: false, defaultValue: 'pending' })
  declare status: (typeof DELIVERY_STATUSES)[number];
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare attemptCount: number;
  @Column(DataType.STRING(255)) declare providerMessageId: string | null;
  @Column(DataType.TEXT) declare lastError: string | null;
  @Column(DataType.DATE) declare sentAt: Date | null;
}
