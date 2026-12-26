import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { PawnPaymentKind } from '../../../application/pawns/ports/pawn.repository.interface.js';

/** The ledger of a loan. The database refuses to change or delete an entry; it answers bigint amounts as text. */
@Table({ schema: 'trade_in', tableName: 'pawn_payment', underscored: true })
export class PawnPaymentModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare pawnContractId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare kind: PawnPaymentKind;
  @Column({ type: DataType.BIGINT, allowNull: false }) declare amountVnd: number | string;
  @Column({ type: DataType.BIGINT, allowNull: false }) declare principalVnd: number | string;
  @Column({ type: DataType.BIGINT, allowNull: false }) declare interestVnd: number | string;
  @Column({ type: DataType.BIGINT, allowNull: false }) declare creditAppliedVnd: number | string;
  @Column({ type: DataType.JSONB, allowNull: false }) declare metadata: Record<string, unknown>;
  @Column({ type: DataType.TEXT, allowNull: false }) declare externalReference: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
}
