import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'agent_gateway', tableName: 'agent_approval', underscored: true, updatedAt: false })
export class AgentApprovalModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare threadId: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare optionId: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare actionsHash: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare approverUserId: number;
}
