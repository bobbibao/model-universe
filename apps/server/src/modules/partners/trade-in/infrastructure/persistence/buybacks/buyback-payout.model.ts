import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { ISettlement } from '../../../domain/buybacks/buyback.entity.js';

/** The one transfer that settled a request. The database refuses to change or delete it. */
@Table({ schema: 'trade_in', tableName: 'buyback_payout', underscored: true })
export class BuybackPayoutModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare buybackRequestId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare amountVnd: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare externalReference: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare direction: ISettlement['direction'];
}
