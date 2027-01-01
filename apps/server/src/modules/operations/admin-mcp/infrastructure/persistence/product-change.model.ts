import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { ChangeKind, Facts } from '../../domain/product-change.js';

@Table({ schema: 'admin_mcp', tableName: 'product_change', underscored: true, timestamps: false })
export class ProductChangeModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare connectionId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare application: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestKey: string;
  /** SHA-256 of what was asked. */
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestDigest: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare kind: ChangeKind;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare before: Facts;
  @Column({ type: DataType.JSONB, allowNull: false }) declare after: Facts;
  @Column(DataType.TEXT) declare contentVersion: string | null;
  @Column(DataType.INTEGER) declare undoesId: number | null;
  @Column({ type: DataType.DATE, allowNull: false }) declare createdAt: Date;
}
