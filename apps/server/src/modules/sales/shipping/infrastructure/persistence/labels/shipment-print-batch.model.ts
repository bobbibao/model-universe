import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { LabelSize } from '../../../domain/labels/print-batch.js';

@Table({ schema: 'shipping', tableName: 'shipment_print_batch', underscored: true })
export class ShipmentPrintBatchModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare createdByUserId: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare shipmentIds: number[];
  @Column({ type: DataType.STRING(16), allowNull: false, defaultValue: 'A6' }) declare size: LabelSize;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare labelCount: number;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare reprintCount: number;
}
