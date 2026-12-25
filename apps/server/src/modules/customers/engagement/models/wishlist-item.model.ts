import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** A product a customer keeps an eye on, once. */
@Table({ schema: 'engagement', tableName: 'wishlist_item', underscored: true })
export class WishlistItemModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
}
