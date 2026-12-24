import type { IVoucher, MemberTierName } from '@mu/domain';
import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { CouponSlot } from '../../domain/coupon.entity.js';

@Table({ schema: 'loyalty', tableName: 'coupon', underscored: true })
export class CouponModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare code: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare source: string;
  @Column(DataType.TEXT) declare campaignRef: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare kind: 'standard' | 'member' | 'member_template';
  @Column(DataType.INTEGER) declare ownerUserId: number | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isActive: boolean;
  @Column({ type: DataType.DATE, allowNull: false }) declare startDate: Date;
  @Column({ type: DataType.DATE, allowNull: false }) declare expirationDate: Date;
  @Column({ type: DataType.TEXT, allowNull: false }) declare benefitType: CouponSlot;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare discountPercent: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare fixedAmountVnd: number;
  @Column(DataType.INTEGER) declare maxDiscountVnd: number | null;
  @Column(DataType.INTEGER) declare maxShippingVnd: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare minOrderVnd: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare cartType: IVoucher['cartType'];
  @Column(DataType.JSONB) declare eligibleSkus: string[] | null;
  @Column(DataType.JSONB) declare excludedSkus: string[] | null;
  @Column(DataType.TEXT) declare minTier: MemberTierName | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare requiresClaim: boolean;
  @Column(DataType.INTEGER) declare usageLimit: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare usageCount: number;
  @Column(DataType.INTEGER) declare budgetVnd: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare budgetUsedVnd: number;
  @Column(DataType.INTEGER) declare reservedOrderId: number | null;
  @Column(DataType.INTEGER) declare reservedHoldId: number | null;
  @Column(DataType.DATE) declare usedAt: Date | null;
}
