import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { CampaignKind, GrowthCapability } from '../../../domain/shared/capability.js';
import type { CampaignObjective, CampaignStatus } from '../../../domain/campaigns/marketing-campaign.js';

@Table({ schema: 'marketing', tableName: 'marketing_campaign', underscored: true })
export class MarketingCampaignModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare ref: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare kind: CampaignKind;
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  @Column({ type: DataType.JSONB, allowNull: false }) declare channels: GrowthCapability[];
  @Column({ type: DataType.TEXT, allowNull: false }) declare objective: CampaignObjective;
  @Column(DataType.TEXT) declare threadId: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: CampaignStatus;
  @Column(DataType.DATE) declare startsAt: Date | null;
  @Column(DataType.DATE) declare endsAt: Date | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare budgetVnd: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare utmCampaign: string;
  @Column(DataType.INTEGER) declare agentActionId: number | null;
}
