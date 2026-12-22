import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IProviderPayment } from '../../application/ports/payment-gateway.interface.js';

/** The account that paid, as payOS signed it. Refunds go back to these accounts only. */
@Table({ schema: 'payments', tableName: 'payment_source', underscored: true, updatedAt: false })
export class PaymentSourceModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare linkId: number;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'payos' }) declare provider: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reference: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare amountVnd: number;
  @Column(DataType.TEXT) declare bankBin: string | null;
  @Column(DataType.TEXT) declare bankName: string | null;
  @Column(DataType.TEXT) declare accountNumber: string | null;
  @Column(DataType.TEXT) declare accountName: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare verifiedBy: IProviderPayment['verifiedBy'];
}
