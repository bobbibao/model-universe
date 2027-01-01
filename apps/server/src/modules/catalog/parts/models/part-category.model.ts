import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'parts', tableName: 'part_category', underscored: true })
export class PartCategoryModel extends Model {
  @Column(DataType.INTEGER) declare parentId: number | null;
  /** The code of a top category is in the SKU of its parts. */
  @Column({ type: DataType.TEXT, allowNull: false }) declare code: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  @Column(DataType.TEXT) declare nameEn: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare slug: string;
  @Column(DataType.TEXT) declare imageUrl: string | null;
  @Column(DataType.TEXT) declare description: string | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare sortOrder: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isActive: boolean;
}
