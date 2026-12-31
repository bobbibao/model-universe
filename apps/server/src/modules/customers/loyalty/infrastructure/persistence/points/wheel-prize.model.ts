import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { WheelPrize } from '../../../domain/points/wheel.policy.js';

@Table({ schema: 'loyalty', tableName: 'wheel_prize', underscored: true })
export class WheelPrizeModel extends Model {
  @Column({ type: DataType.STRING(40), allowNull: false }) declare label: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare weight: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare prize: WheelPrize;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare validDays: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isActive: boolean;
}
