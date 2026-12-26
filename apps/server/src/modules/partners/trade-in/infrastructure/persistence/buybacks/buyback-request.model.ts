import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IBuybackProps } from '../../../domain/buybacks/buyback.entity.js';

/** A request with its current state; its history is in `buyback_event`. */
@Table({ schema: 'trade_in', tableName: 'buyback_request', underscored: true })
export class BuybackRequestModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestDigest: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: IBuybackProps['status'];
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare asset: IBuybackProps['asset'];
  @Column({ type: DataType.JSONB, allowNull: false }) declare declaredIssues: IBuybackProps['declaredIssues'];
  @Column(DataType.JSONB) declare estimate: IBuybackProps['estimate'];
  @Column(DataType.JSONB) declare inspectedIssues: IBuybackProps['inspectedIssues'];
  @Column(DataType.JSONB) declare comparison: IBuybackProps['comparison'];
  @Column(DataType.JSONB) declare preliminaryOffer: IBuybackProps['preliminaryOffer'];
  @Column(DataType.JSONB) declare finalOffer: IBuybackProps['finalOffer'];
  @Column(DataType.JSONB) declare conditionCase: IBuybackProps['conditionCase'];
  @Column(DataType.TEXT) declare conditionCaseStatus: IBuybackProps['conditionCaseStatus'];
  @Column(DataType.TEXT) declare conditionCaseReviewNote: string | null;
  @Column(DataType.INTEGER) declare referenceProductId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare referenceCondition: IBuybackProps['referenceCondition'];
  @Column(DataType.TEXT) declare evidenceRequest: string | null;
  @Column(DataType.TEXT) declare reviewRequest: string | null;
  @Column(DataType.TEXT) declare inboundReference: string | null;
  @Column(DataType.TEXT) declare inspection: string | null;
  @Column(DataType.INTEGER) declare policyVersion: number | null;
  @Column(DataType.DATE) declare ownershipTransferredAt: Date | null;
  @Column(DataType.INTEGER) declare productId: number | null;
  @Column(DataType.JSONB) declare returnTerms: IBuybackProps['returnTerms'];
  @Column(DataType.INTEGER) declare tradeProductId: number | null;
  @Column(DataType.JSONB) declare tradeQuote: IBuybackProps['tradeQuote'];
}
