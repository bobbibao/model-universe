import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** What a customer finds in the inbox of the account. */
@Table({ schema: 'notifications', tableName: 'commerce_notification', underscored: true, updatedAt: false })
export class CustomerNoticeModel extends Model {
  @Column({ type: DataType.DATE, allowNull: false }) declare availableAt: Date;
  @Column(DataType.DATE) declare cancelledAt: Date | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.STRING(255), allowNull: false }) declare dedupeKey: string;
  @Column({ type: DataType.STRING(255), allowNull: false }) declare kind: string;
  /** The order, reservation, contract or member it is about. */
  @Column({ type: DataType.INTEGER, allowNull: false }) declare entityId: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare details: Readonly<Record<string, unknown>>;
  @Column(DataType.DATE) declare readAt: Date | null;
}
