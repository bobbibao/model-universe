import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { StockSource } from '../../inventory/index.js';
import type { IPartDefect } from '../policies/part-sheet.js';
import type { PartStatus } from '../policies/part-status.policy.js';

/** What the shop knows about a part besides its product row. */
@Table({ schema: 'parts', tableName: 'part', underscored: true })
export class PartModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false, primaryKey: true }) declare productId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: PartStatus;
  /** Goes up with every save. */
  @Column({ type: DataType.INTEGER, allowNull: false, field: 'version' }) declare savedVersion: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare categoryId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare conditionId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare source: StockSource;
  @Column(DataType.TEXT) declare sourceNote: string | null;
  @Column(DataType.TEXT) declare warehouseLocation: string | null;
  @Column(DataType.TEXT) declare joint: string | null;
  @Column(DataType.TEXT) declare compatibilityNote: string | null;
  @Column(DataType.TEXT) declare defectPlace: string | null;
  @Column(DataType.TEXT) declare defectSeverity: IPartDefect['severity'] | null;
  @Column(DataType.TEXT) declare defectEffect: string | null;
  @Column(DataType.INTEGER) declare salePriceVnd: number | null;
  @Column(DataType.DATE) declare saleStartsAt: Date | null;
  @Column(DataType.DATE) declare saleEndsAt: Date | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare createdByUserId: number;
}
