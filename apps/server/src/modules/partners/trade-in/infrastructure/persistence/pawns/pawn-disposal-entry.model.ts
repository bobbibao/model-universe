import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IDisposalEntry } from '../../../domain/pawns/pawn-disposal.policy.js';

/** The ledger of a disposal. The database refuses to change or delete an entry; it answers bigint amounts as text. */
@Table({ schema: 'trade_in', tableName: 'pawn_disposal_entry', underscored: true, updatedAt: false })
export class PawnDisposalEntryModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare pawnContractId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare kind: IDisposalEntry['kind'];
  @Column({ type: DataType.BIGINT, allowNull: false }) declare amountVnd: number | string;
  @Column({ type: DataType.BIGINT, allowNull: false }) declare costsVnd: number | string;
  @Column(DataType.INTEGER) declare orderItemId: number | null;
  /** The transfer that proves the sale: one of the two. */
  @Column(DataType.INTEGER) declare receiptId: number | null;
  @Column(DataType.INTEGER) declare prepaymentId: number | null;
  @Column(DataType.TEXT) declare externalReference: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
  @Column(DataType.JSONB) declare statement: IDisposalEntry['statement'];
}
