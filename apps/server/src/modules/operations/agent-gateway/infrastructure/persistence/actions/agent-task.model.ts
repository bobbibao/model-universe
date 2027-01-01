import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { AgentTaskStatus } from '../../../application/actions/ports/agent-task.repository.interface.js';

@Table({ schema: 'agent_gateway', tableName: 'agent_task', underscored: true })
export class AgentTaskModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare title: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare assigneeRole: string;
  @Column(DataType.TEXT) declare description: string | null;
  @Column(DataType.DATE) declare dueAt: Date | null;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'OPEN' }) declare status: AgentTaskStatus;
  @Column(DataType.INTEGER) declare agentActionId: number | null;
}
