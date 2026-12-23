import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'products', tableName: 'condition_node', underscored: true })
export class ConditionNodeModel extends Model {
  @Column(DataType.INTEGER) declare parentId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare nameVi: string;
}
