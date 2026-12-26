import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { AdObjective } from '../../../domain/ads/ad-content.js';
import type { AdStatus } from '../../../domain/ads/ad.entity.js';
import type { AdPlatformName } from '../../../domain/shared/capability.js';

@Table({ schema: 'marketing', tableName: 'ad_campaign', underscored: true })
export class AdCampaignModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare ref: string;
  @Column(DataType.TEXT) declare campaignRef: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare platform: AdPlatformName;
  @Column(DataType.TEXT) declare externalId: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: AdStatus;
  @Column({ type: DataType.TEXT, allowNull: false }) declare objective: AdObjective;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare dailyBudgetVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare totalBudgetVnd: number;
  @Column(DataType.DATE) declare startsAt: Date | null;
  @Column(DataType.DATE) declare endsAt: Date | null;
  @Column(DataType.DATE) declare activatedAt: Date | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare linkPath: string;
  /** Written by today's shop too, see `ad-creative.schema.ts`. */
  @Column({ type: DataType.JSONB, allowNull: false }) declare creative: object;
  @Column({ type: DataType.JSONB, allowNull: false }) declare platformData: Record<string, string>;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isStopPending: boolean;
  @Column(DataType.INTEGER) declare agentActionId: number | null;
}
