import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** The database lets nobody change more of it than the units left. */
@Table({ schema: 'inventory', tableName: 'stock_lot', underscored: true, updatedAt: false })
export class StockLotModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare quantity: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare unitsLeft: number;
  @Column(DataType.INTEGER) declare unitCostVnd: number | null;
  @Column({ type: DataType.DATE, allowNull: false }) declare receivedAt: Date;
}
