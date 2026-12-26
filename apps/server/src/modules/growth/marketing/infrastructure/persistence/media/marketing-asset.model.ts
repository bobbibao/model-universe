import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'marketing', tableName: 'marketing_asset', underscored: true })
export class MarketingAssetModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare kind: 'image' | 'video';
  @Column({ type: DataType.TEXT, allowNull: false }) declare url: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare title: string;
  @Column(DataType.INTEGER) declare uploadedByUserId: number | null;
}
