import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Every value a setting had, and who changed it. */
@Table({ schema: 'agent_gateway', tableName: 'agent_setting_audit', underscored: true, updatedAt: false })
export class AgentSettingAuditModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare key: string;
  @Column(DataType.JSONB) declare oldValue: unknown;
  @Column({ type: DataType.JSONB, allowNull: false }) declare newValue: unknown;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  @Column(DataType.INTEGER) declare changedByUserId: number | null;
  @Column(DataType.TEXT) declare reason: string | null;
}
