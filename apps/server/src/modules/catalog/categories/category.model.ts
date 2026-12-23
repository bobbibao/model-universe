import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'categories', tableName: 'category', underscored: true })
export class CategoryModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  /** Its page in the shop: /cua-hang/<slug>. */
  @Column({ type: DataType.TEXT, allowNull: false }) declare slug: string;
}
