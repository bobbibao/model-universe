import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'loyalty', tableName: 'loyalty_ledger', underscored: true, updatedAt: false })
export class LoyaltyLedgerModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare lifetimeDelta: number;
}
