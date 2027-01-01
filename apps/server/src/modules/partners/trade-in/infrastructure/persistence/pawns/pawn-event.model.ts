import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** The history of a contract. The database refuses to change or delete an entry. */
@Table({ schema: 'trade_in', tableName: 'pawn_event', underscored: true })
export class PawnEventModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare pawnContractId: number;
  @Column(DataType.INTEGER) declare actorUserId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare action: string;
  @Column({ type: DataType.JSONB, allowNull: false }) declare details: Record<string, unknown>;
}
