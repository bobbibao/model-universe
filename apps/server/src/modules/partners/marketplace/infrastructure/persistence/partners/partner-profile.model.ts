import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { IPartnerApplication } from '../../../domain/partners/partner-application.js';
import type { IPendingBankChange, PartnerStatus } from '../../../domain/partners/partner.entity.js';

@Table({ schema: 'marketplace', tableName: 'partner_profile', underscored: true })
export class PartnerProfileModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare requestDigest: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare status: PartnerStatus;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare version: number;
  @Column({ type: DataType.JSONB, allowNull: false }) declare application: IPartnerApplication;
  @Column({ type: DataType.JSONB, allowNull: false }) declare currentEvidenceIds: readonly number[];
  @Column(DataType.DATE) declare identityVerifiedAt: Date | null;
  @Column(DataType.DATE) declare bankVerifiedAt: Date | null;
  @Column(DataType.JSONB) declare pendingBankChange: IPendingBankChange | null;
  @Column(DataType.INTEGER) declare maxListings: number | null;
  @Column(DataType.INTEGER) declare maxListingValueVnd: number | null;
}
