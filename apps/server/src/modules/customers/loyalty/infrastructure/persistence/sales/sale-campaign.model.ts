import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IPlannedSale, IWeeklySaleRule } from '../../../domain/sales/sale-campaign.policy.js';

/** One row, `weekly_rule`, holds the rule of the weekly sales; the others are campaigns. */
@Table({ schema: 'loyalty', tableName: 'sale_campaign', underscored: true })
export class SaleCampaignModel extends Model {
  @Column({ type: DataType.STRING, allowNull: false, unique: true }) declare key: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare title: string;
  @Column(DataType.TEXT) declare description: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare kind: 'manual' | 'weekly' | 'weekly_rule';
  @Column({ type: DataType.DATE, allowNull: false }) declare startsAt: Date;
  @Column(DataType.DATE) declare endsAt: Date | null;
  @Column(DataType.DATE) declare revokedAt: Date | null;
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: {} })
  declare settings: { readonly products?: readonly IPlannedSale[] } | IWeeklySaleRule;
  @Column(DataType.INTEGER) declare createdByUserId: number | null;
}
