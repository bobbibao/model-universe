import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { CompatibilityStatus } from '../policies/part-sheet.js';

@Table({ schema: 'parts', tableName: 'part_compatibility', underscored: true })
export class PartCompatibilityModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false, primaryKey: true }) declare productId: number;
  @Column({ type: DataType.INTEGER, allowNull: false, primaryKey: true }) declare modelId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: CompatibilityStatus;
  @Column(DataType.TEXT) declare note: string | null;
}
