import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'marketplace', tableName: 'partner_event', underscored: true })
export class PartnerEventModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare partnerId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare action: string;
  @Column({ type: DataType.JSONB, allowNull: false }) declare details: Record<string, unknown>;
}
