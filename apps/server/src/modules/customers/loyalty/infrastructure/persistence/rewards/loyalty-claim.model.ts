import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IClaim } from '../../../domain/rewards/claim.entity.js';

@Table({ schema: 'loyalty', tableName: 'loyalty_claim', underscored: true })
export class LoyaltyClaimModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: 'submitted' }) declare status: IClaim['status'];
  @Column({ type: DataType.STRING, allowNull: false }) declare transactionReference: string;
  @Column({ type: DataType.DATE, allowNull: false }) declare transactionDate: Date;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare claimedVnd: number;
  @Column(DataType.INTEGER) declare recognizedVnd: number | null;
  @Column(DataType.STRING) declare verifiedReference: string | null;
  @Column(DataType.TEXT) declare productName: IClaim['productName'];
  @Column(DataType.INTEGER) declare quantity: IClaim['quantity'];
  @Column(DataType.TEXT) declare channel: IClaim['channel'];
  @Column(DataType.TEXT) declare orderCode: IClaim['orderCode'];
  @Column(DataType.TEXT) declare transferCode: IClaim['transferCode'];
  @Column(DataType.TEXT) declare trackingCode: IClaim['trackingCode'];
  @Column(DataType.INTEGER) declare awardedPoints: IClaim['awardedPoints'];
  @Column(DataType.TEXT) declare note: string | null;
  @Column(DataType.TEXT) declare reviewReason: string | null;
  @Column(DataType.INTEGER) declare reviewedByUserId: number | null;
  @Column(DataType.DATE) declare reviewedAt: Date | null;
}
