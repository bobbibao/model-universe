import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { PaymentMethod } from '../../finance/index.js';

/** Profit the owner really took. The database refuses to change or delete a row. */
@Table({ schema: 'capital', tableName: 'profit_payout', underscored: true, updatedAt: false })
export class ProfitPayoutModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare allocationId: number;
  /** Below zero in the entry that takes another one back. The driver returns a bigint as text. */
  @Column({ type: DataType.BIGINT, allowNull: false }) declare amountVnd: number | string;
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare paidOn: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare paymentMethod: PaymentMethod;
  /** The money of the shop right before, as the owner counted it. */
  @Column(DataType.BIGINT) declare fundBeforeVnd: number | string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare note: string;
  @Column(DataType.INTEGER) declare reversesId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestDigest: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
}
