import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IGift } from '../../domain/gift.policy.js';

@Table({ schema: 'gifts', tableName: 'gift', underscored: true })
export class GiftModel extends Model {
  @Column({ type: DataType.STRING(80), allowNull: false }) declare name: string;
  @Column(DataType.STRING(500)) declare imageUrl: string | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare stock: number;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare givenCount: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare minOrderVnd: number;
  @Column({ type: DataType.ARRAY(DataType.INTEGER), allowNull: false }) declare productIds: number[];
  @Column({ type: DataType.ARRAY(DataType.TEXT), allowNull: false }) declare itemTypes: IGift['itemTypes'][number][];
  @Column({ type: DataType.ARRAY(DataType.TEXT), allowNull: false }) declare modelKinds: IGift['modelKinds'][number][];
  @Column({ type: DataType.ARRAY(DataType.TEXT), allowNull: false }) declare brandNames: string[];
  @Column({ type: DataType.ARRAY(DataType.INTEGER), allowNull: false }) declare categoryIds: number[];
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isPerItem: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isActive: boolean;
}
