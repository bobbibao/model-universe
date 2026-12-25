import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Every version of a cost type and who made it. The database refuses to change or delete one. */
@Table({ schema: 'finance', tableName: 'finance_config_audit', underscored: true, updatedAt: false })
export class CostTypeChangeModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare costTypeId: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare snapshot: object;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
}
