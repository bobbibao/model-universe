import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'products', tableName: 'product_image', underscored: true })
export class ProductImageModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare url: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare sortOrder: number;
}
