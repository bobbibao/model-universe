import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { AgentCapability } from '../../../domain/shared/capability.js';
import type { OutcomeVerdict } from '../../../domain/campaigns/outcome.js';

@Table({ schema: 'marketing', tableName: 'marketing_outcome', underscored: true })
export class MarketingOutcomeModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare threadId: string;
  @Column(DataType.TEXT) declare campaignRef: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare capability: AgentCapability;
  @Column({ type: DataType.TEXT, allowNull: false }) declare verdict: OutcomeVerdict;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare incrementalRevenueVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare incrementalProfitVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare spendVnd: number;
  @Column(DataType.DOUBLE) declare confidence: number | null;
  @Column({ type: DataType.DATE, allowNull: false }) declare measuredAt: Date;
  @Column(DataType.JSONB) declare details: object | null;
}
