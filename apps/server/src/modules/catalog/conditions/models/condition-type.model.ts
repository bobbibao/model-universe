import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'products', tableName: 'product_condition_type', underscored: true })
export class ConditionTypeModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare key: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare nameVi: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare nameEn: string;
  @Column(DataType.TEXT) declare descriptionVi: string | null;
  @Column(DataType.TEXT) declare descriptionEn: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare skuSuffix: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare sortOrder: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isActive: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isSystem: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare uniqueUnit: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare requiresMissingAccessories: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare requiresDefects: boolean;
  @Column(DataType.INTEGER) declare createdByUserId: number | null;
}
