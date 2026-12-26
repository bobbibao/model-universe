import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { AdjustmentReason } from '../../../domain/stock/stock-adjustment.policy.js';

/** The database refuses to change or delete an adjustment. */
@Table({ schema: 'inventory', tableName: 'stock_adjustment', underscored: true, updatedAt: false })
export class StockAdjustmentModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare stockBefore: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare stockAfter: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: AdjustmentReason;
  @Column(DataType.TEXT) declare note: string | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare adjustedByUserId: number;
}
