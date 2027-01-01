import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { DeliveryMethod, HoldStatus, IHoldRecipient } from '../../domain/hold.entity.js';

@Table({ schema: 'reservations', tableName: 'reservation', underscored: true })
export class HoldModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.STRING, allowNull: false }) declare productName: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare imageUrl: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare quantity: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare unitPriceVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare totalVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare paidVnd: number;
  @Column({ type: DataType.STRING, allowNull: false }) declare status: HoldStatus;
  @Column(DataType.DATE) declare startedAt: Date | null;
  @Column(DataType.DATE) declare expiresAt: Date | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare extensionDays: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare inventoryAllocated: boolean;
  @Column(DataType.JSONB) declare shipping: IHoldRecipient | null;
  @Column(DataType.STRING) declare deliveryMethod: DeliveryMethod | null;
  @Column(DataType.INTEGER) declare orderId: number | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare policyVersion: number;
  @Column({ type: DataType.STRING, allowNull: false }) declare ruleVersion: string;
  @Column(DataType.JSONB) declare acceptedTerms: Record<string, unknown> | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare originalMerchandiseVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare discountVnd: number;
  @Column(DataType.JSONB) declare benefitSnapshot: Record<string, unknown> | null;
  /** Only on holds of the old shop; the code of the voucher is in `benefitSnapshot`. */
  @Column(DataType.INTEGER) declare couponId: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare couponBudgetVnd: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare couponReserved: boolean;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare depositTransferredVnd: number;
  @Column(DataType.DATE) declare depositTransferredAt: Date | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare reconciliationRequired: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare disputed: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare paymentReversed: boolean;
  @Column({ type: DataType.JSONB, allowNull: false }) declare modelSnapshot: Record<string, unknown>;
}
