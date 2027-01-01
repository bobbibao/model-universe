import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'shipping', tableName: 'shipping_carton', underscored: true })
export class ShippingCartonModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare code: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare innerLengthCm: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare innerWidthCm: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare innerHeightCm: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare outerLengthCm: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare outerWidthCm: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare outerHeightCm: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare tareWeightGram: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare costVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare maxLoadGram: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false, field: 'active' }) declare isActive: boolean;
}
