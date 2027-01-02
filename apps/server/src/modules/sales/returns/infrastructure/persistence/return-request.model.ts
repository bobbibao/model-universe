import { Column, DataType, HasMany, Model, Table } from 'sequelize-typescript';
import type { IReturnProps, ISupportTerms, ResolutionStatus } from '../../domain/return.entity.js';
import { ReturnItemModel } from './return-item.model.js';

@Table({ schema: 'returns', tableName: 'return_request', underscored: true })
export class ReturnRequestModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare orderId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.STRING(32), allowNull: false, defaultValue: 'REQUESTED' })
  declare status: IReturnProps['status'];
  @Column(DataType.TEXT) declare customerNote: string | null;
  @Column(DataType.TEXT) declare adminNote: string | null;
  @Column(DataType.DATE) declare receivedAt: Date | null;
  @Column(DataType.DATE) declare processedAt: Date | null;
  @Column(DataType.INTEGER) declare processedByUserId: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare resolutionVersion: number;
  @Column(DataType.STRING(255)) declare resolutionStatus: ResolutionStatus | null;
  @Column(DataType.JSONB) declare resolutionTerms: ISupportTerms | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare resolutionInventoryAllocated: boolean;
  @Column(DataType.DATE) declare confirmedAt: Date | null;
  @Column(DataType.INTEGER) declare confirmedByUserId: number | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false }) declare isOpenedByShop: boolean;
  @Column(DataType.TEXT) declare evidenceNote: string | null;
  @Column(DataType.DATE) declare evidenceDueAt: Date | null;
  @HasMany(() => ReturnItemModel, 'returnRequestId') declare items: ReturnItemModel[];
}
