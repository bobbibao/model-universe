import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IBankAccount } from '../../domain/bank-account.js';
import type { IPayoutProgress } from '../../domain/payout.js';
import type { IAutoApproval, IPaidFrom } from '../../domain/refund-to-source.policy.js';
import type { IRefundHistoryEntry, RefundPurpose, RefundStatus } from '../../domain/refund.entity.js';

/** `details` under the names of the first shop. */
export interface IMoneyOperationDetails {
  readonly reason: string;
  readonly account: IBankAccount;
  readonly accountHash: string;
  readonly history: readonly IRefundHistoryEntry[];
  readonly source?: IPaidFrom;
  readonly autoApproval?: IAutoApproval | undefined;
  readonly payout?: IPayoutProgress;
}

/** Refunds, under the table name of the first shop. The database refuses to change their terms or to delete one. */
@Table({ schema: 'refunds', tableName: 'money_operation', underscored: true })
export class MoneyOperationModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare purpose: RefundPurpose;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare entityId: number;
  /** The driver returns a bigint as text. */
  @Column({ type: DataType.BIGINT, allowNull: false }) declare amountVnd: number | string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare requestedByUserId: number;
  @Column(DataType.INTEGER) declare approvedByUserId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestDigest: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: RefundStatus;
  @Column({ type: DataType.JSONB, allowNull: false }) declare details: IMoneyOperationDetails;
  @Column(DataType.TEXT) declare providerReference: string | null;
  @Column(DataType.TEXT) declare providerEventKey: string | null;
  @Column(DataType.DATE) declare completedAt: Date | null;
}
