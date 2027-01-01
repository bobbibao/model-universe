import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'reservations', tableName: 'reservation_event', underscored: true })
export class HoldEventModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare reservationId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
  @Column({ type: DataType.STRING, allowNull: false }) declare action: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
  @Column({ type: DataType.JSONB, allowNull: false }) declare details: Record<string, unknown>;
}
