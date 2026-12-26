import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IPackagePlan } from '../../../domain/packing/package-plan.js';

@Table({ schema: 'shipping', tableName: 'order_package_plan', underscored: true })
export class OrderPackagePlanModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare orderId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: 'PROPOSED' | 'SUPERSEDED';
  @Column(DataType.JSONB) declare plan: IPackagePlan | null;
  @Column({ type: DataType.JSONB, allowNull: false }) declare alternatives: readonly IPackagePlan[];
  @Column({ type: DataType.JSONB, allowNull: false }) declare estimatedProductIds: readonly number[];
  @Column({ type: DataType.INTEGER, allowNull: false }) declare chargedFeeVnd: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare inputsDigest: string;
  @Column(DataType.INTEGER) declare createdByUserId: number | null;
  @Column(DataType.TEXT) declare note: string | null;
}
