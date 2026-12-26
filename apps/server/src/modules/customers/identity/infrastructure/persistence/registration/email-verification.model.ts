import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { VerificationPurpose } from '../../../application/registration/ports/email-verification.repository.interface.js';

@Table({ schema: 'identity', tableName: 'email_verification', underscored: true })
export class EmailVerificationModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare email: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare purpose: VerificationPurpose;
  @Column({ type: DataType.TEXT, allowNull: false }) declare otpHash: string;
  @Column({ type: DataType.DATE, allowNull: false }) declare expiresAt: Date;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare attempts: number;
  @Column(DataType.DATE) declare verifiedAt: Date | null;
  @Column(DataType.TEXT) declare signUpTokenHash: string | null;
  @Column(DataType.DATE) declare signUpExpiresAt: Date | null;
}
