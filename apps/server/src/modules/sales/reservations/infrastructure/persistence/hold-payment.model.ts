import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { HoldPaymentKind } from '../../domain/hold-ledger.js';

@Table({ schema: 'reservations', tableName: 'reservation_payment', underscored: true })
export class HoldPaymentModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare reservationId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare confirmedByUserId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare amountVnd: number;
  @Column({ type: DataType.STRING, allowNull: false }) declare externalReference: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare kind: HoldPaymentKind;
  @Column({ type: DataType.JSONB, allowNull: false }) declare metadata: Record<string, unknown>;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
}
