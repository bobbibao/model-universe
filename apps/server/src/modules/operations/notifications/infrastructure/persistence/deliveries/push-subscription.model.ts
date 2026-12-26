import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** A browser that shows notices of the shop, also while no page of it is open. */
@Table({ schema: 'notifications', tableName: 'push_subscription', underscored: true, updatedAt: false })
export class PushSubscriptionModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  /** The address at the push service of the browser; who knows it and the keys can write to the browser. */
  @Column({ type: DataType.TEXT, allowNull: false }) declare endpoint: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare publicKey: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare authSecret: string;
}
