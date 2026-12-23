import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'pricing', tableName: 'product_cost_profile', underscored: true })
export class ProductCostProfileModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: 'DRAFT' | 'APPROVED' | 'RETIRED';
  @Column({ type: DataType.INTEGER, allowNull: false }) declare buyInVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare repairVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare packagingVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare handlingVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare shippingSubsidyVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare fixedFeeVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare expectedReturnVnd: number;
}
