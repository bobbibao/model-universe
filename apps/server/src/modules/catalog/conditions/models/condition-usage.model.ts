import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Who ever used a condition. Never deleted: a condition with a history is retired, not removed. */
@Table({ schema: 'products', tableName: 'condition_usage', underscored: true, updatedAt: false })
export class ConditionUsageModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare nodeId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare entityType: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare entityId: number;
}
