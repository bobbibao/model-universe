import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { ShipmentStatus } from '../../../domain/shipments/shipment.entity.js';

@Table({ schema: 'shipping', tableName: 'order_shipment_event', underscored: true, updatedAt: false })
export class OrderShipmentEventModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare shipmentId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare providerEventId: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: ShipmentStatus;
  @Column({ type: DataType.BOOLEAN, allowNull: false, field: 'applied' }) declare isApplied: boolean;
  @Column(DataType.TEXT) declare reason: string | null;
  @Column(DataType.TEXT) declare carrierStatus: string | null;
  @Column(DataType.INTEGER) declare actorUserId: number | null;
  @Column({ type: DataType.JSONB, allowNull: false }) declare details: Record<string, unknown>;
}
