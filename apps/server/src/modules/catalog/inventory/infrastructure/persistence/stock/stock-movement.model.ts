import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IStockCause } from '../../../domain/stock/stock-movement.js';

/** The database refuses to change or delete a movement. */
@Table({ schema: 'inventory', tableName: 'stock_movement', underscored: true, updatedAt: false })
export class StockMovementModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare quantityChange: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare stockAfter: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare cause: IStockCause['type'];
  @Column({ type: DataType.INTEGER, allowNull: false }) declare causeId: number;
}
