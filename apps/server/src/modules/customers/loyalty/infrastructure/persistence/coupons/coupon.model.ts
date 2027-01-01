import type { IVoucher, MemberTierName } from '@mu/domain';
import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { CouponSlot } from '../../../domain/coupons/coupon.entity.js';

@Table({ schema: 'loyalty', tableName: 'coupon', underscored: true })
export class CouponModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare code: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare title: string;
  @Column(DataType.TEXT) declare description: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false }) declare isPublic: boolean;
  /** The template a member's own code follows. */
  @Column(DataType.INTEGER) declare templateId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare source: string;
  @Column(DataType.TEXT) declare campaignRef: string | null;
  /** The recorded action of the agent that made it. */
  @Column(DataType.INTEGER) declare agentActionId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'standard' }) declare kind:
    'standard' | 'member' | 'member_template';
  @Column(DataType.INTEGER) declare ownerUserId: number | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true }) declare isActive: boolean;
  @Column({ type: DataType.DATE, allowNull: false }) declare startDate: Date;
  @Column({ type: DataType.DATE, allowNull: false }) declare expirationDate: Date;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'discount' }) declare benefitType: CouponSlot;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare discountPercent: number;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare fixedAmountVnd: number;
  @Column(DataType.INTEGER) declare maxDiscountVnd: number | null;
  @Column(DataType.INTEGER) declare maxShippingVnd: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare minOrderVnd: number;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'any' }) declare cartType: IVoucher['cartType'];
  @Column(DataType.JSONB) declare eligibleSkus: string[] | null;
  @Column(DataType.JSONB) declare excludedSkus: string[] | null;
  @Column(DataType.TEXT) declare minTier: MemberTierName | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false }) declare requiresClaim: boolean;
  /** How many members may save it, and how many did. */
  @Column(DataType.INTEGER) declare claimLimit: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare claimedCount: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false }) declare profitGuard: boolean;
  @Column(DataType.INTEGER) declare usageLimit: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare usageCount: number;
  @Column(DataType.INTEGER) declare budgetVnd: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare budgetUsedVnd: number;
  @Column(DataType.INTEGER) declare reservedOrderId: number | null;
  @Column(DataType.INTEGER) declare reservedHoldId: number | null;
  @Column(DataType.DATE) declare usedAt: Date | null;
  /** The policy a member's reward was issued under. */
  @Column(DataType.JSONB) declare policySnapshot: object | null;
}
