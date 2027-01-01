import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** A day or season people buy presents for, such as Tết. */
@Table({ schema: 'market', tableName: 'market_event', underscored: true })
export class MarketEventModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare code: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare startsOn: string;
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare endsOn: string;
  /** How long before it a campaign should be ready. */
  @Column({ type: DataType.INTEGER, allowNull: false }) declare leadDays: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare categories: string[];
}
