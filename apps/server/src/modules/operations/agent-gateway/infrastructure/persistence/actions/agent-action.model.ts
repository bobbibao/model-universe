import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { AgentActionStatus } from '../../../application/actions/ports/agent-action.repository.interface.js';
import type { IAgentAnswer } from '../../../domain/actions/agent-request.js';
import type { AgentUndo } from '../../../application/actions/agent-undo.js';

@Table({ schema: 'agent_gateway', tableName: 'agent_action', underscored: true })
export class AgentActionModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare idempotencyKey: string;
  /** The path the agent called; `revert` for a revert. */
  @Column({ type: DataType.TEXT, allowNull: false }) declare endpoint: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestHash: string;
  @Column({ type: DataType.JSONB, allowNull: false }) declare responseBody: IAgentAnswer;
  @Column(DataType.JSONB) declare undoData: AgentUndo | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: AgentActionStatus;
  @Column(DataType.TEXT) declare revertedByKey: string | null;
  @Column(DataType.DATE) declare revertedAt: Date | null;
  @Column(DataType.TEXT) declare threadId: string | null;
  @Column(DataType.TEXT) declare runId: string | null;
  @Column(DataType.TEXT) declare optionId: string | null;
  @Column(DataType.TEXT) declare actionId: string | null;
  @Column(DataType.INTEGER) declare stepNo: number | null;
  @Column(DataType.TEXT) declare writeClass: string | null;
  @Column(DataType.TEXT) declare approvalMode: string | null;
  @Column(DataType.INTEGER) declare approverUserId: number | null;
  @Column(DataType.TEXT) declare grantJti: string | null;
  @Column(DataType.TEXT) declare riskTier: string | null;
  @Column(DataType.TEXT) declare policyVersion: string | null;
  @Column(DataType.TEXT) declare modelProfile: string | null;
  @Column(DataType.TEXT) declare promptVersion: string | null;
  @Column(DataType.TEXT) declare traceId: string | null;
}
