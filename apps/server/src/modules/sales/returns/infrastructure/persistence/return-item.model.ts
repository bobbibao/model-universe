import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IReturnLine, ReturnReason } from '../../domain/return.entity.js';

@Table({ schema: 'returns', tableName: 'return_item', underscored: true })
export class ReturnItemModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare returnRequestId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare orderItemId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare quantity: number;
  @Column({ type: DataType.STRING(32), allowNull: false }) declare reason: ReturnReason;
  @Column(DataType.STRING(32)) declare condition: IReturnLine['condition'];
  @Column(DataType.INTEGER) declare refundAmountVnd: number | null;
  @Column(DataType.DATE) declare restockedAt: Date | null;
}
