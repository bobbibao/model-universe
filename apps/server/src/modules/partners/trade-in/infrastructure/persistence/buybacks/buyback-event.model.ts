import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** The history of a request. The database refuses to change or delete an entry. */
@Table({ schema: 'trade_in', tableName: 'buyback_event', underscored: true })
export class BuybackEventModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare buybackRequestId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare action: string;
  @Column({ type: DataType.JSONB, allowNull: false }) declare details: Record<string, unknown>;
}
