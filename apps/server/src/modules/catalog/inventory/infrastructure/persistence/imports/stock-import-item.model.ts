import { Column, DataType, ForeignKey, Model, Table } from 'sequelize-typescript';
import { StockImportModel } from './stock-import.model.js';

@Table({ schema: 'inventory', tableName: 'stock_import_item', underscored: true })
export class StockImportItemModel extends Model {
  @ForeignKey(() => StockImportModel)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare stockImportId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare quantity: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare importPriceVnd: number;
  @Column(DataType.TEXT) declare location: string | null;
}
