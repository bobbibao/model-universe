import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { CostBasis, CostCategory } from '../policies/expense.policy.js';

/** What the shop spends money on, with the usual price of one unit. A removed one stays for the expenses that name it. */
@Table({ schema: 'finance', tableName: 'finance_cost_type', underscored: true })
export class CostTypeModel extends Model {
  /** Of a type the shop books by itself. */
  @Column(DataType.TEXT) declare code: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare category: CostCategory;
  @Column({ type: DataType.TEXT, allowNull: false }) declare basis: CostBasis;
  @Column({ type: DataType.TEXT, allowNull: false }) declare unit: string;
  /** The driver returns a bigint as text. */
  @Column({ type: DataType.BIGINT, allowNull: false }) declare unitCostVnd: number | string;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isActive: boolean;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  @Column(DataType.DATE) declare deletedAt: Date | null;
}
