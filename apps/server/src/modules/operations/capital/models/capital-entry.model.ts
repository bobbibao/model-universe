import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { PaymentMethod } from '../../finance/index.js';
import type { CapitalKind } from '../policies/capital.policy.js';

/** Money the owner put into the shop or took back. The database refuses to change or delete a row. */
@Table({ schema: 'capital', tableName: 'capital_entry', underscored: true, updatedAt: false })
export class CapitalEntryModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare kind: CapitalKind;
  @Column({ type: DataType.TEXT, allowNull: false }) declare contributor: string;
  /** Below zero when the entry takes another one back. The driver returns a bigint as text. */
  @Column({ type: DataType.BIGINT, allowNull: false }) declare amountVnd: number | string;
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare effectiveOn: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare paymentMethod: PaymentMethod;
  @Column({ type: DataType.TEXT, allowNull: false }) declare note: string;
  @Column(DataType.INTEGER) declare reversesId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestDigest: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
}
