import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'orders', tableName: 'order_item', underscored: true })
export class OrderItemModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare orderId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare productName: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare imageUrl: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare quantity: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare unitPriceVnd: number;
  @Column(DataType.JSONB) declare modelSnapshot: Record<string, unknown> | null;
}
