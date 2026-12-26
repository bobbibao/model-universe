import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IConditionNode, ItemType } from '../policies/condition-tree.policy.js';

@Table({ schema: 'products', tableName: 'condition_node', underscored: true })
export class ConditionNodeModel extends Model {
  @Column(DataType.INTEGER) declare parentId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare key: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare nameVi: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare nameEn: string;
  @Column(DataType.TEXT) declare description: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare selectable: boolean;
  @Column({ type: DataType.TEXT, allowNull: false }) declare selectionMode: IConditionNode['selectionMode'];
  @Column({ type: DataType.JSONB, allowNull: false }) declare itemTypes: ItemType[];
  @Column({ type: DataType.INTEGER, allowNull: false }) declare sortOrder: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isActive: boolean;
  /** Goes up with every change, so nobody overwrites what somebody else just saved. */
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare version: number;
}
