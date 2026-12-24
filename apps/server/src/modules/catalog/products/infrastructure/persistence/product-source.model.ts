import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Written by catalog imports, never by the shop itself. */
@Table({ schema: 'products', tableName: 'product_source', underscored: true })
export class ProductSourceModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare catalogKey: string;
  @Column(DataType.TEXT) declare manufacturerSku: string | null;
  @Column(DataType.TEXT) declare variantName: string | null;
  @Column(DataType.TEXT) declare productType: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare imageStatus: string;
  @Column(DataType.TEXT) declare imageSourceUrl: string | null;
  @Column(DataType.TEXT) declare imageSearchUrl: string | null;
  @Column(DataType.TEXT) declare retailerSku: string | null;
  @Column(DataType.TEXT) declare verification: string | null;
  @Column(DataType.TEXT) declare sourceUrl: string | null;
  @Column(DataType.TEXT) declare priceSource: string | null;
  @Column(DataType.TEXT) declare notes: string | null;
}
