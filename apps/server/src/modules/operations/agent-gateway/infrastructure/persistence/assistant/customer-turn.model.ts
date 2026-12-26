import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Gone as soon as the worker learned from it. */
@Table({ schema: 'agent_gateway', tableName: 'customer_turn', underscored: true, updatedAt: false })
export class CustomerTurnModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare said: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare answered: string;
}
