import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'loyalty', tableName: 'free_shipping_reward', underscored: true })
export class FreeShippingRewardModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare maxShippingVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare points: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare minOrderVnd: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isActive: boolean;
}
