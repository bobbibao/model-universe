import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IPawnProps } from '../../../domain/pawns/pawn.entity.js';

/** A contract with its current state; its history is in `pawn_event`. */
@Table({ schema: 'trade_in', tableName: 'pawn_contract', underscored: true })
export class PawnContractModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestDigest: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: IPawnProps['status'];
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare asset: IPawnProps['asset'];
  @Column(DataType.JSONB) declare conditionCase: IPawnProps['conditionCase'];
  @Column(DataType.TEXT) declare conditionCaseStatus: IPawnProps['conditionCaseStatus'];
  @Column(DataType.TEXT) declare conditionCaseReviewNote: string | null;
  @Column(DataType.INTEGER) declare referenceProductId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare referenceCondition: IPawnProps['referenceCondition'];
  @Column(DataType.JSONB) declare webQuote: IPawnProps['webQuote'];
  @Column(DataType.JSONB) declare terms: IPawnProps['terms'];
  @Column({ type: DataType.JSONB, allowNull: false }) declare governance: IPawnProps['governance'];
  @Column(DataType.TEXT) declare contractReference: string | null;
  @Column({ type: DataType.JSONB, allowNull: false }) declare contractEvidenceIds: readonly number[];
  @Column(DataType.DATE) declare custodyAt: Date | null;
  @Column(DataType.TEXT) declare custodyReference: string | null;
  @Column(DataType.DATE) declare disbursedAt: Date | null;
  @Column(DataType.DATE) declare dueAt: Date | null;
  @Column(DataType.DATE) declare paidAt: Date | null;
  @Column(DataType.DATE) declare handbackAt: Date | null;
  @Column(DataType.DATE) declare disposedAt: Date | null;
  @Column(DataType.JSONB) declare disposalStatement: IPawnProps['disposalStatement'];
  @Column(DataType.DATE) declare disposalSettledAt: Date | null;
  @Column(DataType.INTEGER) declare productId: number | null;
  @Column(DataType.JSONB) declare extensionRequest: IPawnProps['extensionRequest'];
}
