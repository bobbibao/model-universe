import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { SourceStatus } from '../policies/market.policy.js';

/** How the last run of a collector went. */
@Table({ schema: 'market', tableName: 'market_source', underscored: true })
export class MarketSourceModel extends Model {
  @Column({ type: DataType.TEXT, primaryKey: true }) declare name: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: SourceStatus;
  @Column(DataType.TEXT) declare detail: string | null;
  @Column(DataType.DATE) declare lastRunAt: Date | null;
  @Column(DataType.DATE) declare lastSuccessAt: Date | null;
}
