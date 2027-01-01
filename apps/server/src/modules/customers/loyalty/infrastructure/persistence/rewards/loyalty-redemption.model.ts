import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { GiftRecipient, IRedemption } from '../../../domain/rewards/redemption.entity.js';

@Table({ schema: 'loyalty', tableName: 'loyalty_redemption', underscored: true })
export class LoyaltyRedemptionModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.STRING, allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare rewardKey: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare pointsCost: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare rewardSnapshot: Record<string, unknown>;
  @Column(DataType.INTEGER) declare couponId: number | null;
  @Column(DataType.INTEGER) declare giftProductId: number | null;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: 'issued' }) declare status: IRedemption['status'];
  @Column(DataType.JSONB) declare shipping: GiftRecipient | null;
  @Column(DataType.TEXT) declare fulfillmentReference: string | null;
  @Column(DataType.INTEGER) declare fulfilledByUserId: number | null;
  @Column(DataType.DATE) declare fulfilledAt: Date | null;
}
