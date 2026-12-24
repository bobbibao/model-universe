import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { PayableType } from '../../domain/payable.js';
import type { PaymentLinkStatus } from '../../domain/payment-link.entity.js';

@Table({ schema: 'payments', tableName: 'payment_link', underscored: true })
export class PaymentLinkModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare payableType: PayableType;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare payableId: number;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'payos' }) declare provider: string;
  /** The driver returns a bigint as text; generated codes stay below `Number.MAX_SAFE_INTEGER`. */
  @Column({ type: DataType.BIGINT, allowNull: false }) declare providerOrderCode: number | string;
  @Column(DataType.INTEGER) declare orderId: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare amountVnd: number;
  @Column(DataType.TEXT) declare description: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: PaymentLinkStatus;
  @Column(DataType.DATE) declare expiresAt: Date | null;
  @Column(DataType.TEXT) declare providerLinkId: string | null;
  @Column(DataType.TEXT) declare checkoutUrl: string | null;
  @Column(DataType.TEXT) declare qrCode: string | null;
  @Column(DataType.TEXT) declare bankBin: string | null;
  @Column(DataType.TEXT) declare accountNumber: string | null;
  @Column(DataType.TEXT) declare accountName: string | null;
  @Column(DataType.DATE) declare paidAt: Date | null;
  @Column(DataType.TEXT) declare externalReference: string | null;
}
