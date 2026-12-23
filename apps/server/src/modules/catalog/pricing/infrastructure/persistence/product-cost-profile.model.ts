import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { ICostProfileRecord } from '../../domain/unit-cost.js';

@Table({ schema: 'pricing', tableName: 'product_cost_profile', underscored: true })
export class ProductCostProfileModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare productId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: ICostProfileRecord['status'];
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare proposedByUserId: number;
  @Column(DataType.INTEGER) declare approvedByUserId: number | null;
  @Column(DataType.DATE) declare approvedAt: Date | null;
  @Column(DataType.INTEGER) declare retiredByUserId: number | null;
  @Column(DataType.DATE) declare retiredAt: Date | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare buyInVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare repairVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare packagingVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare handlingVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare shippingSubsidyVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare fixedFeeVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare expectedReturnVnd: number;
}
