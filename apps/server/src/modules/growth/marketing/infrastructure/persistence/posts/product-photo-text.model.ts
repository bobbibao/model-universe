import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** What an admin wrote on the photos of a product. */
@Table({ schema: 'marketing', tableName: 'product_photo_text', underscored: true })
export class ProductPhotoTextModel extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true }) declare productId: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare content: object;
}
