import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IPackage, IShipmentRecipient, ShipmentStatus } from '../../../domain/shipments/shipment.entity.js';

@Table({ schema: 'shipping', tableName: 'order_shipment', underscored: true })
export class OrderShipmentModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare orderId: number;
  @Column(DataType.INTEGER) declare createdByUserId: number | null;
  /** Who the shop deals with; the carrier behind it is `carrierId`. */
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'SUPERAI' }) declare carrier: string;
  @Column(DataType.INTEGER) declare carrierId: number | null;
  @Column(DataType.TEXT) declare carrierName: string | null;
  @Column(DataType.TEXT) declare carrierCode: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare mode: 'live' | 'simulate';
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.TEXT, field: 'carrier_order_id' }) declare shopCode: string | null;
  @Column(DataType.TEXT) declare trackingNumber: string | null;
  @Column(DataType.TEXT) declare trackingUrl: string | null;
  @Column({ type: DataType.JSONB, allowNull: false }) declare recipientSnapshot: IShipmentRecipient;
  @Column({ type: DataType.JSONB, allowNull: false }) declare packageSnapshot: IPackage;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare shippingFeeVnd: number;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'shop' }) declare feePayer: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare codAmountVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productBalanceVnd: number;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'CREATED' }) declare status: ShipmentStatus;
  @Column(DataType.TEXT) declare failureReason: string | null;
  @Column(DataType.TEXT) declare carrierStatus: string | null;
  @Column(DataType.DATE) declare lastSyncedAt: Date | null;
  @Column(DataType.DATE) declare labelPrintedAt: Date | null;
  @Column(DataType.INTEGER) declare printBatchId: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare printCount: number;
  @Column(DataType.INTEGER) declare packagePlanId: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 1 }) declare parcelIndex: number;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 1 }) declare parcelCount: number;
}
