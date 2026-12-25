import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** A customer waits for a product that is sold out. It stops by itself once the customer was told. */
@Table({ schema: 'engagement', tableName: 'restock_subscription', underscored: true })
export class RestockSubscriptionModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true, field: 'active' }) declare isActive: boolean;
  /** Goes up each time the customer waits again, so that each wait is told once. */
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 1 }) declare cycle: number;
  @Column(DataType.DATE) declare notifiedAt: Date | null;
}
