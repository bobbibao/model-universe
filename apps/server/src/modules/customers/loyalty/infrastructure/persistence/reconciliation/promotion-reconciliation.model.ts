import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IPromotionReport } from '../../../domain/reconciliation/reconciliation.policy.js';

@Table({ schema: 'loyalty', tableName: 'promotion_reconciliation', underscored: true, updatedAt: false })
export class PromotionReconciliationModel extends Model {
  @Column({ type: DataType.STRING(10), allowNull: false, unique: true }) declare day: string;
  @Column({ type: DataType.JSONB, allowNull: false }) declare report: IPromotionReport;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare problemCount: number;
}
