import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { INewReturnEvent } from '../../application/ports/return.repository.interface.js';
import type { ISupportTerms } from '../../domain/return.entity.js';

export interface IReturnEventDetails {
  readonly version: number;
  /** `null` for a step that is about no offer. */
  readonly terms: ISupportTerms | null;
  readonly note?: string;
  readonly externalReference?: string;
  readonly details?: string;
  readonly refundId?: number | null;
}

@Table({ schema: 'returns', tableName: 'return_event', underscored: true, updatedAt: false })
export class ReturnEventModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare returnRequestId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
  @Column({ type: DataType.STRING(255), allowNull: false }) declare action: INewReturnEvent['action'];
  @Column({ type: DataType.JSONB, allowNull: false }) declare details: IReturnEventDetails;
  @Column(DataType.INTEGER) declare productId: number | null;
}
