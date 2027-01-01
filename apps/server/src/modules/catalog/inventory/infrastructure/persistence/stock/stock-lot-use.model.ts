import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IStockCause } from '../../../domain/stock-movement.js';

/** The database refuses to change or delete one. */
@Table({ schema: 'inventory', tableName: 'stock_lot_use', underscored: true, updatedAt: false })
export class StockLotUseModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare lotId: number;
  /** Negative for units that came back. */
  @Column({ type: DataType.INTEGER, allowNull: false }) declare quantity: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare cause: IStockCause['type'];
  @Column({ type: DataType.INTEGER, allowNull: false }) declare causeId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare owner: IStockCause['type'];
  @Column({ type: DataType.INTEGER, allowNull: false }) declare ownerId: number;
}
