import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { PriceSource } from '../policies/market.policy.js';

/** A sale or promotion a competitor runs. */
@Table({ schema: 'market', tableName: 'market_competitor_campaign', underscored: true })
export class CompetitorCampaignModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare competitorId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare title: string;
  /** The slug of a category of ours. */
  @Column(DataType.TEXT) declare category: string | null;
  @Column({ type: DataType.DOUBLE, field: 'discount_pct' }) declare discountPercent: number | null;
  @Column(DataType.DATE) declare startsAt: Date | null;
  @Column(DataType.DATE) declare endsAt: Date | null;
  @Column(DataType.TEXT) declare url: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare source: PriceSource;
  @Column({ type: DataType.DATE, allowNull: false }) declare observedAt: Date;
}
