import { Column, DataType, HasMany, Model, Table } from 'sequelize-typescript';
import type { StockSource } from '../../../domain/stock-import.js';
import { StockImportItemModel } from './stock-import-item.model.js';

@Table({ schema: 'inventory', tableName: 'stock_import', underscored: true })
export class StockImportModel extends Model {
  @Column(DataType.INTEGER) declare supplierId: number | null;
  @Column(DataType.TEXT) declare source: StockSource | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare createdByUserId: number;
  @Column(DataType.TEXT) declare note: string | null;
  /** PostgreSQL sends a bigint as text. */
  @Column({ type: DataType.BIGINT, allowNull: false }) declare totalCostVnd: number | string;
  @Column(DataType.TEXT) declare requestKey: string | null;
  @HasMany(() => StockImportItemModel) declare items?: StockImportItemModel[];
}
