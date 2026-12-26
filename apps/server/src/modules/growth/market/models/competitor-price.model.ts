import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { PriceSource } from '../policies/market.policy.js';

/** What a competitor asked for something on a day. */
@Table({ schema: 'market', tableName: 'market_competitor_price', underscored: true })
export class CompetitorPriceModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare competitorId: number;
  /** The same product in our shop, when somebody matched it. */
  @Column(DataType.INTEGER) declare ourProductId: number | null;
  @Column(DataType.TEXT) declare url: string | null;
  /** The collector reads this page again every day. */
  @Column({ type: DataType.BOOLEAN, allowNull: false, field: 'watch' }) declare isWatched: boolean;
  @Column({ type: DataType.TEXT, allowNull: false }) declare source: PriceSource;
  @Column(DataType.TEXT) declare title: string | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare priceVnd: number;
  @Column({ type: DataType.DATE, allowNull: false }) declare observedAt: Date;
  /** How sure the collector is of what it read, 0 to 1. */
  @Column({ type: DataType.DOUBLE, allowNull: false }) declare confidence: number;
}
