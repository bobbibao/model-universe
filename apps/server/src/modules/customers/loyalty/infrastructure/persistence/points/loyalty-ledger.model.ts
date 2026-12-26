import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { INewLedgerEntry } from '../../../domain/points/ledger-entry.js';

@Table({ schema: 'loyalty', tableName: 'loyalty_ledger', underscored: true, updatedAt: false })
export class LoyaltyLedgerModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
  @Column({ type: DataType.STRING, allowNull: false, unique: true }) declare sourceReference: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare kind: INewLedgerEntry['kind'];
  @Column({ type: DataType.INTEGER, allowNull: false }) declare balanceDelta: number;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare lifetimeDelta: number;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare usedDelta: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare policyVersion: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: {} }) declare details: Record<string, unknown>;
}
