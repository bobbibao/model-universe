import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** The database refuses to change or delete a transfer. */
@Table({ schema: 'inventory', tableName: 'stock_transfer', underscored: true, updatedAt: false })
export class StockTransferModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare fromProductId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare toProductId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare quantity: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare unitCostVnd: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare transferredByUserId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestKey: string;
}
