import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Every category of a part, the main one included. */
@Table({ schema: 'parts', tableName: 'part_category_link', underscored: true, timestamps: false })
export class PartCategoryLinkModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false, primaryKey: true }) declare productId: number;
  @Column({ type: DataType.INTEGER, allowNull: false, primaryKey: true }) declare categoryId: number;
}
